// Live fetchers for OSRS Wiki (MediaWiki API), RuneProfile Public API,
// Wise Old Man, and optional local Jagex Hiscores proxy.
// Note: OSRS Wiki's WikiSync API prohibits third-party use, so quest/diary
// auto-sync uses the sanctioned public RuneProfile API instead.

const WIKI_API = 'https://oldschool.runescape.wiki/api.php';
const RUNEPROFILE_API = 'https://api.runeprofile.com/v1/accounts';
const WOM_API = 'https://api.wiseoldman.net/v2/players';

/**
 * Fetches and parses the live Optimal Quest Guide/Ironman page directly from
 * the Old School RuneScape Wiki MediaWiki API. When `currentRevid` is passed
 * and matches the latest revision on the Wiki, returns `{ upToDate: true }`
 * with the revision timestamp without re-downloading the full page HTML.
 */
export async function fetchOptimalIronmanGuide(currentRevid = null) {
  let latestRevid = null;
  let revTimestamp = null;

  try {
    const revUrl = `${WIKI_API}?action=query&prop=revisions&rvprop=ids|timestamp&titles=Optimal_quest_guide/Ironman&format=json&origin=*`;
    const revRes = await fetch(revUrl, { mode: 'cors' });
    if (revRes.ok) {
      const revData = await revRes.json();
      const pages = revData?.query?.pages || {};
      const page = Object.values(pages)[0];
      const latest = page?.revisions?.[0];
      if (latest?.revid) {
        latestRevid = latest.revid;
        revTimestamp = latest.timestamp || null;
        if (currentRevid && Number(latestRevid) === Number(currentRevid)) {
          return {
            upToDate: true,
            revid: latestRevid,
            revTimestamp,
          };
        }
      }
    }
  } catch {
    // Fall through to full parse request
  }

  const url = `${WIKI_API}?action=parse&page=Optimal_quest_guide/Ironman&prop=text|revid&format=json&origin=*`;
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`OSRS Wiki returned HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data?.parse?.text?.['*']) {
    throw new Error('Unexpected response from OSRS Wiki API');
  }
  const parsed = parseOptimalGuideHtml(data.parse.text['*'], data.parse.revid);
  if (revTimestamp) parsed.revTimestamp = revTimestamp;
  return {
    upToDate: Boolean(currentRevid && Number(parsed.revid) === Number(currentRevid)),
    ...parsed,
  };
}

function cleanNoteText(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function extractNoteBlocks(td) {
  if (!td) return [];
  const clone = td.cloneNode(true);
  clone.querySelectorAll('sup, style, script').forEach((el) => el.remove());

  function parseList(listEl) {
    const items = [];
    for (const child of Array.from(listEl.children)) {
      if (child.tagName !== 'LI') continue;
      const textParts = [];
      const sub = [];
      for (const node of Array.from(child.childNodes)) {
        if (node.nodeType === 1 && (node.tagName === 'UL' || node.tagName === 'OL')) {
          sub.push(...parseList(node));
        } else {
          textParts.push(node.textContent || '');
        }
      }
      const text = cleanNoteText(textParts.join(' '));
      if (text || sub.length) {
        const obj = { text };
        if (sub.length) obj.sub = sub;
        items.push(obj);
      }
    }
    return items;
  }

  const blocks = [];
  let looseText = [];
  const flushLoose = () => {
    const t = cleanNoteText(looseText.join(' '));
    looseText = [];
    if (t) blocks.push({ type: 'p', text: t });
  };

  function walk(container) {
    for (const node of Array.from(container.childNodes)) {
      if (node.nodeType === 3) {
        looseText.push(node.textContent || '');
      } else if (node.nodeType === 1) {
        const tag = node.tagName;
        if (tag === 'UL' || tag === 'OL') {
          flushLoose();
          const items = parseList(node);
          if (items.length) blocks.push({ type: 'ul', items });
        } else if (tag === 'P') {
          flushLoose();
          const t = cleanNoteText(node.textContent || '');
          if (t) blocks.push({ type: 'p', text: t });
        } else if (tag === 'DIV') {
          flushLoose();
          walk(node);
        } else if (tag === 'BR') {
          flushLoose();
        } else {
          looseText.push(node.textContent || '');
        }
      }
    }
  }

  walk(clone);
  flushLoose();
  return blocks;
}

/**
 * Parses the live MediaWiki HTML into structured Quest Cape requirements
 * and ordered Ironman steps (quests, unlocks, diaries, and training rows).
 */
export function parseOptimalGuideHtml(htmlString, revid) {
  const doc = new DOMParser().parseFromString(htmlString, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table.wikitable'));
  if (tables.length < 2) {
    throw new Error('Could not locate expected guide tables on Wiki page');
  }

  // Table 0: Quest Cape skill requirements
  const questCapeReqs = {};
  const capRows = Array.from(tables[0].querySelectorAll('tr')).slice(1);
  for (const row of capRows) {
    const cells = Array.from(row.querySelectorAll('th, td')).map((c) => c.textContent.replace(/\s+/g, ' ').trim());
    const numMatch = cells[1]?.match(/^(\d+)/);
    if (cells.length >= 2 && numMatch) {
      questCapeReqs[cells[0]] = parseInt(numMatch[1], 10);
    }
  }

  // Table 1: Ordered optimal Ironman steps
  const stepRows = Array.from(tables[1].querySelectorAll('tr')).slice(1);
  const steps = [];
  let currentPhase = 1;
  let seq = 0;

  for (const row of stepRows) {
    const tds = Array.from(row.querySelectorAll('td'));
    if (tds.length === 0) {
      const text = row.textContent.replace(/\s+/g, ' ').trim();
      if (!text || text.toLowerCase().startsWith('quest/action')) continue;
      seq += 1;
      const m = text.match(/Train\s+([A-Za-z]+)\s+from\s+level\s+(\d+)\s+to\s+level\s+(\d+)/i);
      steps.push({
        id: `step-${seq}`,
        order: seq,
        kind: 'train',
        phase: currentPhase,
        title: text,
        skill: m ? m[1] : null,
        fromLevel: m ? parseInt(m[2], 10) : null,
        targetLevel: m ? parseInt(m[3], 10) : null,
      });
      continue;
    }

    const title = tds[0].textContent.replace(/\s+/g, ' ').trim();
    if (!title) continue;
    seq += 1;

    if (title === 'Fairytale I - Growing Pains') currentPhase = Math.max(currentPhase, 2);
    else if (title === 'Monkey Madness I') currentPhase = Math.max(currentPhase, 3);
    else if (title === 'Desert Treasure I') currentPhase = Math.max(currentPhase, 4);
    else if (title === 'Monkey Madness II' || title === 'Dragon Slayer II' || title === 'Song of the Elves') {
      currentPhase = Math.max(currentPhase, 5);
    }

    const linkEl = tds[0].querySelector('a[href^="/w/"]');
    const wikiPath = linkEl ? linkEl.getAttribute('href') : null;
    const levelsRaw = tds[2] ? tds[2].textContent.replace(/\s+/g, ' ').trim() : '';
    const levelGains = [];
    for (const lm of levelsRaw.matchAll(/(\d+)\s+([A-Za-z]+)/g)) {
      levelGains.push({ skill: lm[2], level: parseInt(lm[1], 10) });
    }

    const qpRaw = tds[3] ? tds[3].textContent.trim() : '0';
    const totalQpRaw = tds[4] ? tds[4].textContent.trim() : '';
    const notes = tds[5] ? cleanNoteText(tds[5].textContent) : '';
    const notesBlocks = tds[5] ? extractNoteBlocks(tds[5]) : [];
    const location = tds[6] ? tds[6].textContent.replace(/\s+/g, ' ').trim() : '';

    let kind = 'quest';
    const tl = title.toLowerCase();
    if (tl.startsWith('unlock:')) kind = 'unlock';
    else if (tl.includes('diary')) kind = 'diary';
    else if (tl.includes('miniquest')) kind = 'miniquest';
    else if (tl.startsWith('partially complete:')) kind = 'partial';

    const canonical = title
      .replace(/^(Partially complete:|Unlock:|Start:)\s*/i, '')
      .replace(/\s*\(miniquest\)$/i, '')
      .trim();

    steps.push({
      id: `step-${seq}`,
      order: seq,
      kind,
      phase: currentPhase,
      title,
      canonical,
      wikiUrl: wikiPath
        ? `https://oldschool.runescape.wiki${wikiPath}`
        : `https://oldschool.runescape.wiki/w/${encodeURIComponent(canonical.replace(/ /g, '_'))}`,
      levelGains,
      qp: /^\d+$/.test(qpRaw) ? parseInt(qpRaw, 10) : 0,
      totalQp: /^\d+$/.test(totalQpRaw) ? parseInt(totalQpRaw, 10) : null,
      notes,
      notesBlocks,
      location,
    });
  }

  return {
    revid,
    fetchedAt: new Date().toISOString(),
    sourceUrl: 'https://oldschool.runescape.wiki/w/Optimal_quest_guide/Ironman',
    questCapeReqs,
    steps,
  };
}

/**
 * Fetches live page intro + last edited timestamp from OSRS Wiki for any boss,
 * minigame, or quest title so users always see current wiki facts on demand.
 */
export async function fetchWikiSummary(wikiTitle) {
  const cleanTitle = wikiTitle.replace(/ /g, '_');
  const url = `${WIKI_API}?action=query&prop=extracts|revisions|info&exintro=1&explaintext=1&exchars=520&rvprop=timestamp&inprop=url&redirects=1&titles=${encodeURIComponent(cleanTitle)}&format=json&origin=*`;
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`Wiki summary HTTP ${res.status}`);
  const data = await res.json();
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  if (!page || page.missing !== undefined) {
    throw new Error('Page not found on OSRS Wiki');
  }
  return {
    title: page.title,
    extract: (page.extract || '').trim(),
    url: page.fullurl || `https://oldschool.runescape.wiki/w/${encodeURIComponent(cleanTitle)}`,
    lastModified: page.revisions?.[0]?.timestamp || null,
  };
}

/**
 * Syncs a player's skills, quests, achievement diaries, and boss KCs from:
 * 1) RuneProfile Public API (levels + quests + achievement diaries)
 * 2) Wise Old Man (Hiscores levels + boss KCs + account type)
 * 3) Optional local /api/hiscores proxy when running via server.mjs
 */
export async function syncPlayerAccount(rsn, mode = 'ironman') {
  const trimmed = rsn.trim();
  if (!trimmed) throw new Error('Enter an Old School RuneScape username');

  const result = {
    rsn: trimmed,
    sources: [],
    accountType: mode,
    levels: {},
    questsSynced: false,
    quests: {}, // { questName: 0 | 1 | 2 }
    diaries: {}, // { areaName: { Easy: bool, Medium: bool, Hard: bool, Elite: bool } }
    collectionLog: [], // obtained item names from RuneProfile CLog
    bossKc: {},
    syncedAt: new Date().toISOString(),
    notes: [],
  };

  // 1. Try RuneProfile Public API (sanctioned third-party API for quests, diaries, skills, clog)
  try {
    const rpRes = await fetch(`${RUNEPROFILE_API}/${encodeURIComponent(trimmed)}/full`, { mode: 'cors' });
    if (rpRes.ok) {
      const rp = await rpRes.json();
      if (rp?.accountType?.key) {
        const key = rp.accountType.key;
        if (key.includes('hardcore')) result.accountType = 'hardcore';
        else if (key.includes('ultimate')) result.accountType = 'ultimate';
        else if (key.includes('ironman')) result.accountType = 'ironman';
      }
      if (Array.isArray(rp?.skills)) {
        for (const s of rp.skills) {
          if (s?.name && typeof s.level === 'number' && s.level > 0) {
            const mapped = s.name === 'Runecrafting' ? 'Runecraft' : s.name;
            result.levels[mapped] = s.level;
          }
        }
      }
      if (Array.isArray(rp?.quests)) {
        result.questsSynced = true;
        for (const q of rp.quests) {
          if (!q?.name) continue;
          const st = q.state === 'finished' ? 2 : q.state === 'in_progress' ? 1 : 0;
          result.quests[q.name] = st;
        }
      }
      if (Array.isArray(rp?.achievementDiaries)) {
        for (const area of rp.achievementDiaries) {
          if (!area?.area || !Array.isArray(area.tiers)) continue;
          result.diaries[area.area] = {};
          for (const t of area.tiers) {
            if (t?.tier) {
              result.diaries[area.area][t.tier] = t.total > 0 && t.completed >= t.total;
            }
          }
        }
      }
      if (Array.isArray(rp?.collectionLog?.tabs)) {
        const seen = new Set();
        for (const tab of rp.collectionLog.tabs) {
          for (const page of tab?.pages || []) {
            for (const it of page?.items || []) {
              if (it?.name && it.quantity > 0) seen.add(it.name);
            }
          }
        }
        result.collectionLog = [...seen];
      }
      result.sources.push('RuneProfile');
    } else if (rpRes.status === 404) {
      result.notes.push('No RuneProfile found for this RSN — install the free RuneProfile plugin in RuneLite and log in once to auto-sync quests and diaries');
    }
  } catch {
    result.notes.push('RuneProfile unreachable from this environment');
  }

  // 2. Try Wise Old Man (CORS-enabled Hiscores + Boss KCs)
  try {
    const womRes = await fetch(`${WOM_API}/${encodeURIComponent(trimmed)}`, { mode: 'cors' });
    if (womRes.ok) {
      const wom = await womRes.json();
      if (wom?.type && !result.sources.includes('RuneProfile')) {
        if (wom.type === 'hardcore') result.accountType = 'hardcore';
        else if (wom.type === 'ultimate') result.accountType = 'ultimate';
        else if (wom.type === 'ironman') result.accountType = 'ironman';
      }
      const skills = wom?.latestSnapshot?.data?.skills || {};
      for (const [key, obj] of Object.entries(skills)) {
        if (key === 'overall') continue;
        const cap = key.charAt(0).toUpperCase() + key.slice(1);
        const mapped = cap === 'Runecrafting' ? 'Runecraft' : cap;
        if (typeof obj?.level === 'number' && obj.level > 0) {
          result.levels[mapped] = Math.max(result.levels[mapped] || 1, obj.level);
        }
      }
      const bosses = wom?.latestSnapshot?.data?.bosses || {};
      for (const [bossKey, obj] of Object.entries(bosses)) {
        if (typeof obj?.kills === 'number' && obj.kills >= 0) {
          result.bossKc[bossKey] = obj.kills;
        }
      }
      result.sources.push('Wise Old Man');
    }
  } catch {
    // ignore; try local proxy next
  }

  // 3. Try local Jagex Hiscores proxy if served by server.mjs and no levels fetched yet
  if (Object.keys(result.levels).length === 0 && window.location.protocol.startsWith('http')) {
    try {
      const hsRes = await fetch(`/api/hiscores?player=${encodeURIComponent(trimmed)}&mode=${encodeURIComponent(mode)}`);
      if (hsRes.ok) {
        const hs = await hsRes.json();
        if (hs?.skills) {
          for (const s of hs.skills) {
            if (s.name && s.name !== 'Overall' && s.level > 0) {
              result.levels[s.name] = s.level;
            }
          }
        }
        if (hs?.activities) {
          for (const a of hs.activities) {
            if (a.name && a.score >= 0) {
              const key = a.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
              result.bossKc[key] = a.score;
            }
          }
        }
        result.sources.push('OSRS Hiscores');
      }
    } catch {
      // ignore if no local proxy
    }
  }

  if (result.sources.length === 0) {
    throw new Error('Could not reach RuneProfile or Wise Old Man for this RSN (fresh accounts may not appear on Hiscores yet—edit skills manually below)');
  }

  return result;
}
