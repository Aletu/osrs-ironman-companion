import { FALLBACK_WIKI_GUIDE } from './data/fallback-wiki.js';
import {
  SKILLS_ORDER,
  PHASES,
  MINIGAMES,
  BOSSES,
  UPKEEP_LOOPS,
  FRESH_ACCOUNT_SKILLS,
  EXAMPLE_MIDGAME_SKILLS,
  EXAMPLE_MIDGAME_QUESTS,
} from './data/progression.js';
import {
  GEAR_SLOTS,
  GEAR_DATA,
  wikiIconUrl,
  skillIconUrl,
} from './data/gear.js';
import {
  fetchOptimalIronmanGuide,
  fetchWikiSummary,
  syncPlayerAccount,
} from './services/osrsApi.js';

const STATE_KEY = 'ironman_companion_state_v1';
const WIKI_CACHE_KEY = 'ironman_companion_wiki_v2';

// Uniform 16px, 1.5px stroke SVG line icons (unslop rule: zero emoji)
const ICONS = {
  compass: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/></svg>',
  scroll: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/></svg>',
  sword: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/></svg>',
  flame: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/></svg>',
  shield: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  grid: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
  refresh: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
  external: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  helm: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a7 7 0 0 0-7 7v7l3 3h8l3-3v-7a7 7 0 0 0-7-7z"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="12" y1="13" x2="12" y2="20"/></svg>',
  chevronDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevronUp: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
};

function normQuest(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/^(partially complete:|unlock:|start:)\s*/i, '')
    .replace(/\s*\(miniquest\)$/i, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNoteBlocks(step, heading = 'Ironman routing notes') {
  const blocks = Array.isArray(step?.notesBlocks) && step.notesBlocks.length > 0 ? step.notesBlocks : null;
  if (!blocks && !step?.notes) return '';

  const renderItems = (items, cls = 'note-list') => `
    <ul class="${cls}">
      ${items.map((it) => `
        <li>
          ${escapeHtml(it.text)}
          ${it.sub && it.sub.length ? renderItems(it.sub, 'note-sublist') : ''}
        </li>
      `).join('')}
    </ul>
  `;

  const body = blocks
    ? blocks.map((b) => (b.type === 'ul' ? renderItems(b.items) : `<p class="note-p">${escapeHtml(b.text)}</p>`)).join('')
    : `<p class="note-p">${escapeHtml(step.notes)}</p>`;

  return `
    <div class="note-heading">${escapeHtml(heading)}</div>
    ${body}
  `;
}

function loadState() {
  const defaults = {
    tab: 'next',
    rsn: '',
    mode: 'ironman',
    lastSyncLabel: 'Manual levels',
    skills: { ...FRESH_ACCOUNT_SKILLS },
    completedQuests: {},     // normalized quest name -> true
    inProgressQuests: {},    // normalized quest name -> true
    completedDiaries: {},    // e.g. "easy ardougne" -> true
    completedSteps: {},      // stepId -> true (manual or non-quest completions)
    manualStepOverrides: {}, // stepId -> false when user explicitly unchecks an inferred step
    skippedSteps: {},        // stepId -> true
    completedMilestones: {},
    skippedMilestones: {},
    upkeepDone: {},
    bossKc: {},
    questPhase: 1,
    questSearch: '',
    showDoneQuests: false,
    milestoneFilter: 'all',
    bossFilter: 'all',
    gearStyle: 'melee',
    ownedGear: {},           // gear item id -> true | false (manual override)
    collectionLog: {},       // normalized lowercase CLog item name -> true
    isPreset: false,
  };
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      skills: { ...FRESH_ACCOUNT_SKILLS, ...(parsed.skills || {}) },
    };
  } catch {
    return defaults;
  }
}

function loadWikiGuide() {
  try {
    const raw = localStorage.getItem(WIKI_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.steps?.length > 50 && parsed.steps.some((s) => Array.isArray(s.notesBlocks))) return parsed;
    }
  } catch {
    // fallback
  }
  return FALLBACK_WIKI_GUIDE;
}

const state = loadState();
let wikiGuide = loadWikiGuide();
let wikiStatus = {
  syncing: false,
  liveSynced: wikiGuide !== FALLBACK_WIKI_GUIDE && Boolean(wikiGuide.liveSynced),
  message: null,
  notice: null, // { type: 'info' | 'ok' | 'err', text: string }
};
let accountSyncing = false;
let pendingSyncRsn = null;
const expandedSteps = new Set();
const wikiSummaryCache = new Map();
let activeDrawer = null; // { type: 'minigame' | 'boss' | 'quest' | 'gear', id: string }
let drawerJustOpened = false;

function saveState() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function calcCombatLevel(skills) {
  const def = skills.Defence || 1;
  const hp = skills.Hitpoints || 10;
  const pray = skills.Prayer || 1;
  const att = skills.Attack || 1;
  const str = skills.Strength || 1;
  const rng = skills.Ranged || 1;
  const mag = skills.Magic || 1;
  const base = 0.25 * (def + hp + Math.floor(pray / 2));
  const melee = 0.325 * (att + str);
  const range = 0.325 * Math.floor(rng * 1.5);
  const mage = 0.325 * Math.floor(mag * 1.5);
  return Math.floor(base + Math.max(melee, range, mage));
}

function calcTotalLevel(skills) {
  return SKILLS_ORDER.reduce((sum, s) => sum + (Number(skills[s]) || 1), 0);
}

function isQuestDone(canonicalName) {
  const key = normQuest(canonicalName);
  if (state.completedQuests[key]) return true;
  if (key.startsWith('recipe for disaster/') && state.completedQuests['recipe for disaster']) {
    return true;
  }
  return false;
}

function isQuestInProgress(canonicalName) {
  const key = normQuest(canonicalName);
  return Boolean(state.inProgressQuests?.[key]) && !isQuestDone(canonicalName);
}

function isDiaryStepDone(title) {
  const tl = String(title || '').toLowerCase();
  const diaries = state.completedDiaries || {};
  if (tl.includes('all easy') && tl.includes('diar')) {
    const easyDone = Object.entries(diaries).filter(([k, v]) => v && k.startsWith('easy ')).length;
    return easyDone >= 12;
  }
  const m = tl.match(/\b(easy|medium|hard|elite)\s+([a-z&\s]+?)\s+diary\b/);
  if (!m) return false;
  const tier = m[1];
  const area = m[2].trim();
  for (const [k, v] of Object.entries(diaries)) {
    if (!v) continue;
    if (k === `${tier} ${area}` || (k.startsWith(`${tier} `) && (k.includes(area) || area.includes(k.slice(tier.length + 1))))) {
      return true;
    }
  }
  return false;
}

function isUntrackedStep(step) {
  if (step.kind === 'unlock') return true;
  const k = normQuest(step.canonical);
  return k === 'knight waves training grounds' || k === 'natural history quiz';
}

function isStepDone(step) {
  if (state.manualStepOverrides?.[step.id] === false) return false;
  if (state.completedSteps[step.id]) return true;

  if (step.kind === 'train') {
    if (step.skill && step.targetLevel) {
      return (state.skills[step.skill] || 1) >= step.targetLevel;
    }
    return false;
  }
  if (step.kind === 'diary') {
    return isDiaryStepDone(step.title);
  }
  if (step.kind === 'partial') {
    // Keep partial quest steps visible as In progress until either manually checked off
    // or the full quest is finished in RuneProfile.
    return isQuestDone(step.canonical);
  }
  if (step.kind === 'unlock') {
    // Hybrid unlock row: "Unlock: Barbarian Assault teleport Partially complete: Alfred Grimhand's Barcrawl"
    if (step.title.toLowerCase().includes("alfred grimhand's barcrawl")) {
      return isQuestDone("Alfred Grimhand's Barcrawl");
    }
    return false;
  }
  if (step.kind === 'quest' || step.kind === 'miniquest') {
    return isQuestDone(step.canonical);
  }
  return false;
}

function calcQuestPoints() {
  let qp = 0;
  const seen = new Set();
  for (const step of wikiGuide.steps) {
    if (step.kind !== 'train' && step.qp > 0 && isStepDone(step)) {
      const key = normQuest(step.canonical);
      if (!seen.has(key)) {
        seen.add(key);
        qp += step.qp;
      }
    }
  }
  return qp;
}

function evaluateMilestone(item) {
  const done = Boolean(state.completedMilestones[item.id]);
  const skipped = Boolean(state.skippedMilestones[item.id]);
  const combat = calcCombatLevel(state.skills);
  const checks = [];
  let hardMissing = 0;
  let hardClose = 0;

  for (const [skill, req] of Object.entries(item.reqSkills || {})) {
    const cur = state.skills[skill] || 1;
    const diff = req - cur;
    const status = diff <= 0 ? 'met' : diff <= 5 ? 'close' : 'missing';
    if (status === 'missing') hardMissing++;
    if (status === 'close') hardClose++;
    checks.push({ label: `${req} ${skill}`, cur, req, status, kind: 'skill' });
  }

  if (item.reqCombat) {
    const diff = item.reqCombat - combat;
    const status = diff <= 0 ? 'met' : diff <= 8 ? 'close' : 'missing';
    if (status === 'missing') hardMissing++;
    if (status === 'close') hardClose++;
    checks.push({ label: `${item.reqCombat} Combat`, cur: combat, req: item.reqCombat, status, kind: 'combat' });
  }

  for (const q of item.reqQuests || []) {
    const met = isQuestDone(q);
    if (!met) hardMissing++;
    checks.push({ label: q, status: met ? 'met' : 'missing', kind: 'quest' });
  }

  // Evaluate comfortable combat recommendations separately for bosses
  const combatChecks = [];
  let recGaps = 0;
  let maxRecGap = 0;
  if (item.recommendedCombat) {
    for (const [skill, rec] of Object.entries(item.recommendedCombat)) {
      const cur = state.skills[skill] || 1;
      const diff = rec - cur;
      const status = diff <= 0 ? 'met' : diff <= 5 ? 'close' : 'missing';
      if (diff > 0) {
        recGaps++;
        if (diff > maxRecGap) maxRecGap = diff;
      }
      combatChecks.push({ label: `${rec} ${skill}`, cur, rec, status });
    }
  }

  let readiness = 'ready';
  let readinessText = 'Ready now';
  if (done) {
    readiness = 'done';
    readinessText = 'Completed';
  } else if (skipped) {
    readiness = 'skipped';
    readinessText = 'Skipped';
  } else if (hardMissing === 0 && hardClose === 0) {
    if (item.recommendedCombat && recGaps > 0) {
      readiness = maxRecGap > 15 ? 'locked' : 'close';
      readinessText = maxRecGap > 15 ? 'Below rec. stats' : 'Almost ready';
    } else {
      readiness = 'ready';
      readinessText = 'Ready now';
    }
  } else if (hardMissing === 0 && hardClose > 0) {
    readiness = 'close';
    readinessText = 'Close (within 5 lvls)';
  } else if (hardMissing === 1 && hardClose === 0 && checks.some((c) => c.kind === 'quest' && c.status === 'missing')) {
    readiness = 'close';
    readinessText = 'Needs 1 quest';
  } else {
    readiness = 'locked';
    readinessText = `Missing ${hardMissing + hardClose} reqs`;
  }

  return { done, skipped, readiness, readinessText, checks, combatChecks };
}

function renderSprite(url, cls = 'osrs-sprite', alt = '') {
  return `<img class="${cls}" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`;
}

function isGearOwned(item) {
  const manual = state.ownedGear?.[item.id];
  if (manual === true) return { owned: true, viaClog: false };
  if (manual === false) return { owned: false, viaClog: false };
  if (Array.isArray(item.clogNames) && item.clogNames.length > 0 && state.collectionLog) {
    for (const name of item.clogNames) {
      if (state.collectionLog[String(name).toLowerCase()]) {
        return { owned: true, viaClog: true };
      }
    }
  }
  return { owned: false, viaClog: false };
}

function evaluateReqBlock(reqBlock) {
  const checks = [];
  let missing = 0;
  let close = 0;
  if (!reqBlock) return { checks, missing, close, allMet: true };

  for (const [skill, req] of Object.entries(reqBlock.skills || {})) {
    const cur = state.skills[skill] || 1;
    const diff = req - cur;
    const status = diff <= 0 ? 'met' : diff <= 5 ? 'close' : 'missing';
    if (status === 'missing') missing++;
    else if (status === 'close') close++;
    checks.push({ label: `${req} ${skill}`, skill, cur, req, status, kind: 'skill' });
  }

  if (reqBlock.combat) {
    const combat = calcCombatLevel(state.skills);
    const diff = reqBlock.combat - combat;
    const status = diff <= 0 ? 'met' : diff <= 8 ? 'close' : 'missing';
    if (status === 'missing') missing++;
    else if (status === 'close') close++;
    checks.push({ label: `${reqBlock.combat} Combat`, cur: combat, req: reqBlock.combat, status, kind: 'combat' });
  }

  for (const q of reqBlock.quests || []) {
    const met = isQuestDone(q);
    if (!met) missing++;
    checks.push({ label: q, status: met ? 'met' : 'missing', kind: 'quest' });
  }

  return { checks, missing, close, allMet: missing === 0 && close === 0 };
}

function evaluateGearItem(item) {
  const { owned, viaClog } = isGearOwned(item);
  const eq = evaluateReqBlock(item.equipReqs);
  const ob = evaluateReqBlock(item.obtainReqs);

  // Deduplicated summary of missing requirements (keep highest level if same skill appears in both)
  const missingSkills = new Map();
  const missingQuests = new Set();
  for (const c of [...eq.checks, ...ob.checks]) {
    if (c.status === 'met') continue;
    if (c.kind === 'skill') {
      const prev = missingSkills.get(c.skill);
      if (!prev || c.req > prev) missingSkills.set(c.skill, c.req);
    } else if (c.kind === 'quest') {
      missingQuests.add(c.label);
    } else if (c.kind === 'combat') {
      missingSkills.set('Combat', Math.max(missingSkills.get('Combat') || 0, c.req));
    }
  }
  const missingLabels = [
    ...[...missingSkills.entries()].map(([skill, req]) => `${req} ${skill}`),
    ...missingQuests,
  ];

  const totalMissing = eq.missing + ob.missing;
  const totalClose = eq.close + ob.close;

  let status = 'locked';
  let statusText = missingLabels.length ? `Needs ${missingLabels.slice(0, 2).join(', ')}${missingLabels.length > 2 ? ` +${missingLabels.length - 2}` : ''}` : 'Locked';

  if (owned) {
    status = 'owned';
    if (!eq.allMet) {
      statusText = viaClog ? 'In log (under stats)' : 'Owned (under stats)';
    } else {
      statusText = viaClog ? 'In log' : 'Owned';
    }
  } else if (eq.allMet && ob.allMet) {
    status = 'obtainable';
    statusText = 'Obtainable now';
  } else if (totalMissing === 0 && totalClose > 0) {
    status = 'close';
    statusText = 'Close (within 5 lvls)';
  } else if (missingLabels.length === 1 && missingQuests.size === 1) {
    status = 'close';
    statusText = 'Needs 1 quest';
  }

  return {
    owned,
    viaClog,
    canEquip: eq.allMet,
    canObtain: ob.allMet,
    equipChecks: eq.checks,
    obtainChecks: ob.checks,
    missingLabels,
    status,
    statusText,
  };
}

function evaluateSlot(styleKey, slotId) {
  const style = GEAR_DATA[styleKey] || GEAR_DATA.melee;
  const rawTiers = style.slots[slotId] || [];
  const tiers = rawTiers.map((item, idx) => ({ item, idx, ev: evaluateGearItem(item) }));

  let bestOwned = null;
  let bestObtainable = null;
  for (const t of tiers) {
    if (t.ev.owned && (t.ev.canEquip || !bestOwned)) bestOwned = t;
    if (t.ev.owned || t.ev.status === 'obtainable') bestObtainable = t;
  }

  let current = null;
  let next = null;
  if (bestOwned) {
    current = bestOwned;
    if (bestObtainable && bestObtainable.idx > bestOwned.idx) {
      next = bestObtainable;
    } else {
      next = tiers[bestOwned.idx + 1] || null;
    }
  } else if (bestObtainable) {
    current = bestObtainable;
    next = tiers[bestObtainable.idx + 1] || null;
  } else {
    current = null;
    next = tiers[0] || null;
  }

  return {
    slot: GEAR_SLOTS.find((s) => s.id === slotId) || { id: slotId, label: slotId },
    tiers,
    current,
    next,
    bestOwned,
    bestObtainable,
  };
}

function toggleGearOwned(itemId) {
  state.ownedGear = state.ownedGear || {};
  let found = null;
  for (const style of Object.values(GEAR_DATA)) {
    for (const items of Object.values(style.slots)) {
      const hit = items.find((it) => it.id === itemId);
      if (hit) {
        found = hit;
        break;
      }
    }
    if (found) break;
  }
  if (!found) return;
  const cur = isGearOwned(found);
  if (cur.owned) {
    if (cur.viaClog) state.ownedGear[itemId] = false;
    else delete state.ownedGear[itemId];
  } else {
    state.ownedGear[itemId] = true;
  }
  saveState();
  render();
}

function getPhaseStats(phaseId) {
  const items = wikiGuide.steps.filter((s) => s.phase === phaseId);
  const done = items.filter((s) => isStepDone(s) || state.skippedSteps[s.id]).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;
  return { total: items.length, done, pct };
}

function setNotice(type, text) {
  wikiStatus.notice = { type, text };
  render();
}

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

async function refreshWikiGuide(silent = false) {
  if (wikiStatus.syncing) return;
  wikiStatus.syncing = true;
  if (!silent) render();
  const prevRevid = wikiGuide?.revid || null;
  try {
    const fresh = await fetchOptimalIronmanGuide(prevRevid);
    const revDate = formatShortDate(fresh.revTimestamp || wikiGuide?.revTimestamp);

    if (fresh.upToDate) {
      wikiGuide = {
        ...wikiGuide,
        liveSynced: true,
        fetchedAt: new Date().toISOString(),
        revTimestamp: fresh.revTimestamp || wikiGuide.revTimestamp || null,
      };
      wikiStatus.liveSynced = true;
      try {
        localStorage.setItem(WIKI_CACHE_KEY, JSON.stringify(wikiGuide));
      } catch {
        // ignore storage errors
      }
      if (!silent) {
        setNotice('info', `Wiki guide is already on the latest version (rev. ${fresh.revid}${revDate ? `, ${revDate}` : ''})`);
      }
    } else {
      const updated = { ...fresh, liveSynced: true };
      delete updated.upToDate;
      wikiGuide = updated;
      wikiStatus.liveSynced = true;
      try {
        localStorage.setItem(WIKI_CACHE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      if (!silent) {
        setNotice('ok', `Updated Optimal Ironman Guide to rev. ${updated.revid}${revDate ? ` (${revDate})` : ''} · ${updated.steps.length} steps`);
      }
    }
  } catch (err) {
    if (!silent) {
      setNotice('info', `Using cached Wiki snapshot (rev. ${wikiGuide.revid}). Live fetch blocked or offline: ${err.message}`);
    }
  } finally {
    wikiStatus.syncing = false;
    render();
  }
}

async function handleAccountSync(rsnInput, modeInput) {
  if (accountSyncing) return;
  const rsn = (rsnInput ?? state.rsn).trim();
  if (!rsn) {
    setNotice('err', 'Enter an Old School RuneScape username to sync');
    return;
  }

  const prevRsn = (state.rsn || '').trim();
  const prevIsPreset = Boolean(state.isPreset);
  const isSameAccount = !prevIsPreset && Boolean(prevRsn) && prevRsn.toLowerCase() === rsn.toLowerCase();
  const switchingAccount = prevIsPreset || (Boolean(prevRsn) && prevRsn.toLowerCase() !== rsn.toLowerCase());

  const prevSkills = { ...state.skills };
  const prevQuests = { ...state.completedQuests };
  const prevInProgress = { ...state.inProgressQuests };
  const prevDiaries = { ...state.completedDiaries };
  const prevClog = { ...state.collectionLog };
  const prevBossKc = { ...state.bossKc };

  accountSyncing = true;
  pendingSyncRsn = rsn;
  render();

  try {
    const res = await syncPlayerAccount(rsn, modeInput || state.mode);

    state.rsn = rsn;
    state.isPreset = false;
    if (res.accountType) state.mode = res.accountType;
    else if (modeInput) state.mode = modeInput;

    // Reset skills to base 1 (10 HP) before applying synced levels so switching from a preset doesn't leave stale levels
    state.skills = { ...FRESH_ACCOUNT_SKILLS };
    for (const [skill, lvl] of Object.entries(res.levels)) {
      if (SKILLS_ORDER.includes(skill)) {
        state.skills[skill] = lvl;
      }
    }

    if (switchingAccount) {
      state.completedQuests = {};
      state.inProgressQuests = {};
      state.completedDiaries = {};
      state.completedSteps = {};
      state.manualStepOverrides = {};
      state.skippedSteps = {};
      state.completedMilestones = {};
      state.skippedMilestones = {};
      state.upkeepDone = {};
      state.ownedGear = {};
      state.collectionLog = {};
      state.bossKc = {};
    }

    // Apply RuneProfile quests, achievement diaries, & collection log if synced
    let questsImported = 0;
    let diariesImported = 0;
    let clogImported = 0;
    const newQuestNames = [];
    let newStartedCount = 0;
    let newDiaryCount = 0;
    const newClogNames = [];

    if (res.questsSynced) {
      state.completedQuests = {};
      state.inProgressQuests = {};
      for (const [qName, qStatus] of Object.entries(res.quests)) {
        const key = normQuest(qName);
        if (qStatus === 2) {
          state.completedQuests[key] = true;
          questsImported++;
          if (isSameAccount && !prevQuests[key]) newQuestNames.push(qName);
        } else if (qStatus === 1) {
          state.inProgressQuests[key] = true;
          if (isSameAccount && !prevInProgress[key] && !prevQuests[key]) newStartedCount++;
        }
      }
      state.completedDiaries = {};
      for (const [area, tiers] of Object.entries(res.diaries || {})) {
        for (const [tier, isDone] of Object.entries(tiers || {})) {
          if (isDone) {
            const dKey = `${tier.toLowerCase()} ${area.toLowerCase()}`;
            state.completedDiaries[dKey] = true;
            diariesImported++;
            if (isSameAccount && !prevDiaries[dKey]) newDiaryCount++;
          }
        }
      }
      if (Array.isArray(res.collectionLog)) {
        state.collectionLog = {};
        for (const itemName of res.collectionLog) {
          const cKey = String(itemName).toLowerCase();
          state.collectionLog[cKey] = true;
          clogImported++;
          if (isSameAccount && !prevClog[cKey]) newClogNames.push(itemName);
        }
      }
    }

    let bossKcGain = 0;
    if (Object.keys(res.bossKc).length > 0) {
      for (const [k, kc] of Object.entries(res.bossKc)) {
        if (isSameAccount && typeof kc === 'number' && kc > (prevBossKc[k] || 0)) {
          bossKcGain += kc - (prevBossKc[k] || 0);
        }
      }
      state.bossKc = { ...state.bossKc, ...res.bossKc };
    }
    state.lastSyncLabel = `Synced via ${res.sources.join(' + ')}`;
    saveState();

    const noteText = !res.questsSynced && res.notes.length ? ` — ${res.notes[0]}` : '';

    if (isSameAccount) {
      const changeParts = [];

      if (newQuestNames.length > 0) {
        const n = newQuestNames.length;
        const detail = n <= 2 ? ` (${newQuestNames.join(', ')})` : '';
        changeParts.push(`${n} new quest${n > 1 ? 's' : ''}${detail}`);
      }
      if (newStartedCount > 0) {
        changeParts.push(`${newStartedCount} quest${newStartedCount > 1 ? 's' : ''} started`);
      }
      if (newDiaryCount > 0) {
        changeParts.push(`${newDiaryCount} new diary tier${newDiaryCount > 1 ? 's' : ''}`);
      }
      if (newClogNames.length > 0) {
        const n = newClogNames.length;
        const detail = n === 1 ? ` (${newClogNames[0]})` : '';
        changeParts.push(`${n} new Collection Log item${n > 1 ? 's' : ''}${detail}`);
      }

      const skillDiffs = [];
      for (const skill of SKILLS_ORDER) {
        const before = prevSkills[skill] || 1;
        const after = state.skills[skill] || 1;
        if (after !== before) {
          skillDiffs.push(`${skill} ${before}→${after}`);
        }
      }
      if (skillDiffs.length > 0) {
        const formatted = skillDiffs.length <= 4
          ? skillDiffs.join(', ')
          : `${skillDiffs.slice(0, 3).join(', ')} +${skillDiffs.length - 3} more skills`;
        changeParts.push(formatted);
      }

      if (bossKcGain > 0) {
        changeParts.push(`+${bossKcGain} boss KC`);
      }

      if (changeParts.length === 0) {
        setNotice('info', `${res.rsn} is already up to date — no new skill, quest, or Collection Log changes${noteText}`);
      } else {
        setNotice('ok', `Updated ${res.rsn}: ${changeParts.join(' · ')}`);
      }
    } else {
      const parts = [];
      if (questsImported > 0) parts.push(`${questsImported} quest${questsImported === 1 ? '' : 's'}`);
      if (diariesImported > 0) parts.push(`${diariesImported} diary tier${diariesImported === 1 ? '' : 's'}`);
      if (clogImported > 0) parts.push(`${clogImported} Collection Log item${clogImported === 1 ? '' : 's'}`);
      const extra = parts.length ? ` (${parts.join(', ')} synced)` : '';
      setNotice(res.questsSynced ? 'ok' : 'info', `Synced ${res.rsn} from ${res.sources.join(' and ')}${extra}${noteText}`);
    }
  } catch (err) {
    setNotice('err', err.message || 'Account sync failed');
  } finally {
    pendingSyncRsn = null;
    accountSyncing = false;
    render();
  }
}

function markStepsUpTo(maxOrder) {
  let count = 0;
  state.manualStepOverrides = state.manualStepOverrides || {};
  for (const step of wikiGuide.steps) {
    if (step.order > maxOrder) break;
    if (step.kind === 'quest' || step.kind === 'miniquest') {
      state.completedQuests[normQuest(step.canonical)] = true;
      state.completedSteps[step.id] = true;
      delete state.manualStepOverrides[step.id];
      delete state.skippedSteps[step.id];
      count++;
    } else if (step.kind !== 'train') {
      state.completedSteps[step.id] = true;
      delete state.manualStepOverrides[step.id];
      delete state.skippedSteps[step.id];
      count++;
    }
  }
  saveState();
  setNotice('ok', `Marked ${count} quest and unlock steps up to #${maxOrder} complete`);
  closeDrawer();
}

async function openDrawer(type, id) {
  drawerJustOpened = true;
  activeDrawer = { type, id };
  render();

  let wikiTitle = null;
  if (type === 'minigame') {
    const item = MINIGAMES.find((m) => m.id === id);
    wikiTitle = item?.wikiTitle;
  } else if (type === 'boss') {
    const item = BOSSES.find((b) => b.id === id);
    wikiTitle = item?.wikiTitle;
  } else if (type === 'quest') {
    const item = wikiGuide.steps.find((s) => s.id === id);
    wikiTitle = item?.canonical;
  }

  if (wikiTitle && !wikiSummaryCache.has(wikiTitle)) {
    wikiSummaryCache.set(wikiTitle, { loading: true });
    render();
    try {
      const summary = await fetchWikiSummary(wikiTitle);
      wikiSummaryCache.set(wikiTitle, { loading: false, data: summary });
    } catch (err) {
      wikiSummaryCache.set(wikiTitle, { loading: false, error: err.message });
    }
    render();
  }
}

function closeDrawer() {
  activeDrawer = null;
  render();
}

function toggleStepDone(stepId) {
  const step = wikiGuide.steps.find((s) => s.id === stepId);
  if (!step) return;
  state.manualStepOverrides = state.manualStepOverrides || {};
  const currentlyDone = isStepDone(step);
  if (step.kind === 'quest' || step.kind === 'miniquest') {
    const key = normQuest(step.canonical);
    if (currentlyDone) {
      delete state.completedQuests[key];
      delete state.completedSteps[step.id];
      state.manualStepOverrides[step.id] = false;
    } else {
      state.completedQuests[key] = true;
      state.completedSteps[step.id] = true;
      delete state.manualStepOverrides[step.id];
      delete state.skippedSteps[step.id];
    }
  } else if (step.kind === 'train') {
    if (currentlyDone) {
      delete state.completedSteps[step.id];
      state.manualStepOverrides[step.id] = false;
    } else {
      state.completedSteps[step.id] = true;
      delete state.manualStepOverrides[step.id];
      if (step.skill && step.targetLevel && (state.skills[step.skill] || 1) < step.targetLevel) {
        state.skills[step.skill] = step.targetLevel;
      }
    }
  } else {
    if (currentlyDone) {
      delete state.completedSteps[step.id];
      state.manualStepOverrides[step.id] = false;
    } else {
      state.completedSteps[step.id] = true;
      delete state.manualStepOverrides[step.id];
      delete state.skippedSteps[step.id];
    }
  }
  saveState();
  render();
}

function toggleStepSkip(stepId) {
  if (state.skippedSteps[stepId]) delete state.skippedSteps[stepId];
  else state.skippedSteps[stepId] = true;
  saveState();
  render();
}

function toggleMilestoneDone(id) {
  if (state.completedMilestones[id]) delete state.completedMilestones[id];
  else {
    state.completedMilestones[id] = true;
    delete state.skippedMilestones[id];
  }
  saveState();
  render();
}

function toggleMilestoneSkip(id) {
  if (state.skippedMilestones[id]) delete state.skippedMilestones[id];
  else {
    state.skippedMilestones[id] = true;
    delete state.completedMilestones[id];
  }
  saveState();
  render();
}

function applyPreset(preset) {
  if (preset === 'fresh') {
    state.rsn = '';
    state.isPreset = true;
    state.mode = 'ironman';
    state.skills = { ...FRESH_ACCOUNT_SKILLS };
    state.completedQuests = {};
    state.inProgressQuests = {};
    state.completedDiaries = {};
    state.completedSteps = {};
    state.manualStepOverrides = {};
    state.skippedSteps = {};
    state.completedMilestones = {};
    state.skippedMilestones = {};
    state.upkeepDone = {};
    state.ownedGear = {};
    state.collectionLog = {};
    state.bossKc = {};
    state.questPhase = 1;
    state.lastSyncLabel = 'Fresh ironman preset';
    setNotice('ok', 'Reset to fresh Ironman (level 3 combat, 0 quest points)');
  } else if (preset === 'midgame') {
    state.rsn = 'Midgame Preview';
    state.isPreset = true;
    state.mode = 'ironman';
    state.skills = { ...EXAMPLE_MIDGAME_SKILLS };
    state.completedQuests = {};
    state.inProgressQuests = {};
    state.completedDiaries = {};
    state.manualStepOverrides = {};
    for (const q of EXAMPLE_MIDGAME_QUESTS) {
      state.completedQuests[normQuest(q)] = true;
    }
    state.completedSteps = {};
    state.skippedSteps = {};
    state.completedMilestones = { wintertodt: true, tempoross: true, scurrius: true, 'crazy-arch': true };
    state.skippedMilestones = {};
    state.upkeepDone = {};
    state.ownedGear = {};
    state.collectionLog = {};
    state.bossKc = { wintertodt: 142, tempoross: 64, scurrius: 38, barrows: 19, lunar_chests: 4 };
    state.questPhase = 3;
    state.lastSyncLabel = 'Mid-game example preset';
    setNotice('ok', 'Loaded example mid-game Ironman (base 60s, Fairy Rings & Monkey Madness I complete)');
  }
  saveState();
  render();
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ironman-companion-${(state.rsn || 'fresh').toLowerCase().replace(/\s+/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Render Views ─────────────────────────────────────────────────────────────

function renderSidebar() {
  const combat = calcCombatLevel(state.skills);
  const total = calcTotalLevel(state.skills);
  const qp = calcQuestPoints();
  const maxQp = wikiGuide.steps.reduce((m, s) => (s.totalQp && s.totalQp > m ? s.totalQp : m), 356);

  const readyMinigames = MINIGAMES.filter((m) => evaluateMilestone(m).readiness === 'ready').length;
  const readyBosses = BOSSES.filter((b) => evaluateMilestone(b).readiness === 'ready').length;
  const remainingSteps = wikiGuide.steps.filter((s) => !isStepDone(s) && !state.skippedSteps[s.id]).length;

  const navItems = [
    { id: 'next', label: 'Next up', shortLabel: 'Next', icon: ICONS.compass, count: null },
    { id: 'quests', label: 'Quest path', shortLabel: 'Quests', icon: ICONS.scroll, count: remainingSteps },
    { id: 'gear', label: 'Gear', shortLabel: 'Gear', icon: ICONS.sword, count: null },
    { id: 'minigames', label: 'Minigames', shortLabel: 'Minigames', icon: ICONS.flame, count: readyMinigames },
    { id: 'bosses', label: 'Bosses', shortLabel: 'Bosses', icon: ICONS.shield, count: readyBosses },
    { id: 'skills', label: 'Skills and sync', shortLabel: 'Skills', icon: ICONS.grid, count: total },
  ];

  const navHtml = navItems.map((n) => `
    <button class="nav-item ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}" ${state.tab === n.id ? 'aria-current="page"' : ''}>
      <span class="nav-icon">${n.icon}</span>
      <span>${n.label}</span>
      ${n.count !== null ? `<span class="nav-count">${n.count}</span>` : ''}
    </button>
  `).join('');

  return `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">${ICONS.helm}</div>
        <div>
          <div class="brand-title">Ironman Companion</div>
          <div class="brand-sub">OSRS progression guide</div>
        </div>
      </div>

      <nav class="nav-group" aria-label="Main navigation">
        ${navHtml}
      </nav>

      <div class="osrs-window account-box">
        <div class="account-header">
          <span class="account-name">${escapeHtml(state.rsn || 'Fresh Ironman')}</span>
          <span class="account-mode">${escapeHtml(state.mode)}</span>
        </div>
        <div class="stat-strip">
          <div class="osrs-slot stat-mini">
            <span class="stat-mini-val tabular">${combat}</span>
            <span class="stat-mini-lbl">Combat</span>
          </div>
          <div class="osrs-slot stat-mini">
            <span class="stat-mini-val tabular">${total}</span>
            <span class="stat-mini-lbl">Total</span>
          </div>
          <div class="osrs-slot stat-mini">
            <span class="stat-mini-val tabular">${qp}/${maxQp}</span>
            <span class="stat-mini-lbl">QP</span>
          </div>
        </div>
        <div class="wiki-meta">
          <div class="wiki-meta-row">
            <a href="${escapeHtml(wikiGuide.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">
              <span>Optimal guide</span>
              ${ICONS.external}
            </a>
            <span class="tabular" style="white-space:nowrap;">rev. ${wikiGuide.revid}</span>
          </div>
          <button class="btn btn-sm" id="btn-refresh-wiki" ${wikiStatus.syncing ? 'disabled' : ''}>
            ${ICONS.refresh}
            <span>${wikiStatus.syncing ? 'Refreshing wiki' : 'Refresh from wiki'}</span>
          </button>
        </div>
      </div>
    </aside>

    <header class="mobile-bar">
      <div class="mobile-top">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <div class="brand-mark" style="width:28px;height:28px;">${ICONS.helm}</div>
          <div style="min-width:0;">
            <div class="brand-title" style="font-size:14px;">Ironman Companion</div>
            <div class="brand-sub meta-inline tabular">
              <span>Cmb ${combat}</span>
              <span>Total ${total}</span>
              <span>${qp} QP</span>
            </div>
          </div>
        </div>
        <button class="btn btn-sm" id="btn-refresh-wiki-mobile" ${wikiStatus.syncing ? 'disabled' : ''}>
          ${ICONS.refresh}
          <span>Wiki</span>
        </button>
      </div>
    </header>

    <nav class="mobile-bottom-nav" aria-label="Mobile navigation">
      ${navItems.map((n) => `
        <button class="mobile-nav-btn ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}" ${state.tab === n.id ? 'aria-current="page"' : ''}>
          <span class="mobile-nav-icon">${n.icon}</span>
          <span class="mobile-nav-label">${n.shortLabel}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

function renderPhaseStrip(activePhase) {
  return `
    <div class="phase-strip">
      ${PHASES.map((p) => {
        const stats = getPhaseStats(p.id);
        return `
          <button class="osrs-window phase-card ${activePhase === p.id ? 'active' : ''}" data-select-phase="${p.id}">
            <div class="phase-card-top">
              <span>${p.short}</span>
              <span class="tabular">${stats.done}/${stats.total}</span>
            </div>
            <div class="phase-card-name">${p.name}</div>
            <div class="progress-track">
              <div class="progress-fill ${stats.pct === 100 ? 'green' : ''}" style="width:${stats.pct}%"></div>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function renderStepRow(step, compact = false) {
  const done = isStepDone(step);
  const skipped = Boolean(state.skippedSteps[step.id]);
  const isExpanded = expandedSteps.has(step.id);

  if (step.kind === 'train') {
    const cur = step.skill ? (state.skills[step.skill] || 1) : null;
    const needed = step.targetLevel;
    return `
      <div class="step-row is-train ${done || skipped ? 'is-done' : ''}">
        <button class="osrs-check ${done ? 'checked' : skipped ? 'skipped' : ''}" data-toggle-step="${step.id}" aria-label="Mark training step complete">
          ${done ? ICONS.check : ''}
        </button>
        <div class="step-num tabular">#${step.order}</div>
        <div class="step-body">
          <div class="step-title-line">
            <span class="dot ${done ? 'dot-green' : 'dot-yellow'}"></span>
            <span class="step-title" data-toggle-step="${step.id}">${escapeHtml(step.title)}</span>
          </div>
          ${step.skill && needed ? `
            <div class="step-subline">
              <span class="tabular">Current ${step.skill}: ${cur} / ${needed}</span>
              ${cur >= needed ? '<span class="status-label done">Level reached</span>' : `<span class="status-label close">${needed - cur} levels to go</span>`}
            </div>
          ` : ''}
        </div>
        <div class="step-actions">
          ${!done ? `<button class="btn btn-sm btn-ghost" data-skip-step="${step.id}">${skipped ? 'Unskip' : 'Skip'}</button>` : ''}
        </div>
      </div>
    `;
  }

  const inProgress = !done && step.canonical && isQuestInProgress(step.canonical);
  const manualOnly = !done && isUntrackedStep(step);
  const gainsHtml = (step.levelGains || [])
    .map((g) => `<span class="meta-chip tabular">${g.level} ${escapeHtml(g.skill)}</span>`)
    .join('');

  return `
    <div class="step-row ${done || skipped ? 'is-done' : ''}">
      <button class="osrs-check ${done ? 'checked' : skipped ? 'skipped' : ''}" data-toggle-step="${step.id}" aria-label="Mark ${escapeHtml(step.title)} complete">
        ${done ? ICONS.check : ''}
      </button>
      <div class="step-num tabular">#${step.order}</div>
      <div class="step-body">
        <div class="step-title-line">
          <span class="dot ${done ? 'dot-green' : inProgress ? 'dot-yellow' : step.kind === 'diary' ? 'dot-blue' : 'dot-red'}"></span>
          <span class="step-title" data-open-drawer="quest:${step.id}">${escapeHtml(step.title)}</span>
          ${inProgress ? '<span class="meta-chip" style="color:var(--osrs-yellow);">In progress</span>' : ''}
          ${manualOnly ? '<span class="meta-chip">Manual check</span>' : ''}
          ${step.qp > 0 ? `<span class="meta-chip tabular">+${step.qp} QP</span>` : ''}
          ${gainsHtml}
        </div>
        <div class="step-subline">
          ${step.location ? `<span>Location: ${escapeHtml(step.location)}</span>` : ''}
          ${step.totalQp ? `<span class="tabular">Total ${step.totalQp} QP</span>` : ''}
        </div>
        ${(step.notesBlocks?.length || step.notes) && isExpanded ? `
          <div class="osrs-parchment step-notes-preview">
            ${renderNoteBlocks(step)}
          </div>
        ` : ''}
      </div>
      <div class="step-actions">
        ${step.notesBlocks?.length || step.notes ? `
          <button class="btn btn-sm btn-ghost" data-expand-step="${step.id}">
            ${isExpanded ? ICONS.chevronUp : ICONS.chevronDown}
            <span>${isExpanded ? 'Hide note' : 'Note'}</span>
          </button>
        ` : ''}
        ${!compact ? `
          <a class="btn btn-sm btn-ghost" href="${escapeHtml(step.wikiUrl)}" target="_blank" rel="noopener noreferrer">
            <span>Wiki</span>
            ${ICONS.external}
          </a>
        ` : ''}
      </div>
    </div>
  `;
}

function renderMilestoneCard(item, type) {
  const ev = evaluateMilestone(item);
  const kc = type === 'boss' && item.womKey && state.bossKc[item.womKey] !== undefined
    ? state.bossKc[item.womKey]
    : null;

  const dotClass =
    ev.readiness === 'ready' || ev.readiness === 'done' ? 'dot-green'
    : ev.readiness === 'close' ? 'dot-yellow'
    : ev.readiness === 'skipped' ? 'dot-muted'
    : 'dot-red';

  let reqPills = '';
  if (ev.checks.length > 0) {
    reqPills = ev.checks.slice(0, 5).map((c) => `
      <span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>
    `).join('');
  } else if (type === 'boss' && ev.combatChecks.length > 0) {
    reqPills = `<span class="meta-chip">Rec</span>${ev.combatChecks.slice(0, 4).map((c) => `
      <span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>
    `).join('')}`;
  } else if (type === 'minigame') {
    reqPills = '<span class="req-pill met">No hard reqs</span>';
  }

  return `
    <div class="osrs-window milestone-card ${ev.done || ev.skipped ? 'is-done' : ''}" data-open-drawer="${type}:${item.id}" tabindex="0" role="button">
      <div class="milestone-head">
        <div class="milestone-head-left">
          ${item.icon ? `
            <div class="osrs-slot osrs-icon-slot">
              ${renderSprite(wikiIconUrl(item.icon), 'osrs-sprite', item.name)}
            </div>
          ` : ''}
          <div style="min-width:0;">
            <h3 class="milestone-title">${escapeHtml(item.name)}</h3>
            <div class="milestone-sub meta-inline">
              <span>Phase ${item.phase}</span>
              <span>${escapeHtml(item.category || item.tier)}</span>
              ${item.playstyle === 'optional' ? '<span>Optional</span>' : ''}
              ${kc !== null ? `<span class="tabular">${kc} KC</span>` : ''}
            </div>
          </div>
        </div>
        <span class="status-label ${ev.readiness}">
          <span class="dot ${dotClass}"></span>
          <span>${ev.readinessText}</span>
        </span>
      </div>

      <p class="milestone-copy">${escapeHtml(item.whyItMatters)}</p>

      ${reqPills ? `<div class="req-list">${reqPills}</div>` : ''}

      <div class="milestone-foot">
        <span class="milestone-foot-text">${type === 'minigame' ? `Stop: ${escapeHtml(item.practicalStop)}` : `Drop: ${escapeHtml(item.targetDrops[0])}`}</span>
        <span style="color:var(--osrs-yellow);flex-shrink:0;">Details</span>
      </div>
    </div>
  `;
}

function renderActiveStepHero(step) {
  if (!step) {
    return `
      <div class="osrs-window hero-step">
        <h2 class="hero-step-title" style="cursor:default;">Optimal quest path complete</h2>
        <p class="milestone-copy">Every step in the live OSRS Wiki Optimal Ironman Quest Guide is checked off. Explore Gear, Minigames, or Bosses for your next goal.</p>
      </div>
    `;
  }

  const isTrain = step.kind === 'train';
  const inProgress = !isTrain && step.canonical && isQuestInProgress(step.canonical);
  const manualOnly = !isTrain && isUntrackedStep(step);
  const curLvl = isTrain && step.skill ? (state.skills[step.skill] || 1) : null;
  const phaseObj = PHASES.find((p) => p.id === step.phase);

  return `
    <div class="osrs-window hero-step">
      <div class="hero-step-top">
        <span class="hero-step-kicker tabular">
          <span>Step #${step.order}</span>
          ${phaseObj ? `<span>${escapeHtml(phaseObj.short)}</span>` : ''}
        </span>
        <div class="hero-step-meta">
          ${inProgress ? '<span class="meta-chip" style="color:var(--osrs-yellow);">In progress</span>' : ''}
          ${manualOnly ? '<span class="meta-chip">Manual check</span>' : ''}
          ${step.qp > 0 ? `<span class="meta-chip tabular">+${step.qp} QP</span>` : ''}
          ${(step.levelGains || []).map((g) => `<span class="meta-chip tabular">${g.level} ${escapeHtml(g.skill)}</span>`).join('')}
        </div>
      </div>

      <h2 class="hero-step-title" ${isTrain ? `data-toggle-step="${step.id}"` : `data-open-drawer="quest:${step.id}"`}>
        ${escapeHtml(step.title)}
      </h2>

      ${isTrain && step.skill && step.targetLevel ? `
        <div class="hero-step-meta meta-inline tabular">
          <span>Current ${escapeHtml(step.skill)}: ${curLvl} / ${step.targetLevel}</span>
          <span style="color:var(--osrs-yellow);">${Math.max(0, step.targetLevel - curLvl)} levels to go</span>
        </div>
      ` : (step.location || step.totalQp) ? `
        <div class="hero-step-meta meta-inline">
          ${step.location ? `<span>Location: ${escapeHtml(step.location)}</span>` : ''}
          ${step.totalQp ? `<span class="tabular">Cumulative ${step.totalQp} QP</span>` : ''}
        </div>
      ` : ''}

      ${!isTrain && (step.notesBlocks?.length || step.notes) ? `
        <div class="osrs-parchment" style="font-size:13px;">
          ${renderNoteBlocks(step, 'Ironman routing notes')}
        </div>
      ` : ''}

      <div class="hero-step-actions">
        <button class="btn btn-primary" data-toggle-step="${step.id}">Mark complete</button>
        ${!isTrain ? `<button class="btn" data-open-drawer="quest:${step.id}">Open guide</button>` : ''}
        ${!isTrain && step.wikiUrl ? `
          <a class="btn btn-ghost" href="${escapeHtml(step.wikiUrl)}" target="_blank" rel="noopener noreferrer">
            <span>OSRS Wiki</span>
            ${ICONS.external}
          </a>
        ` : ''}
        <button class="btn btn-ghost" data-skip-step="${step.id}">Skip step</button>
      </div>
    </div>
  `;
}

function renderNextUpView() {
  const nextSteps = wikiGuide.steps
    .filter((s) => !isStepDone(s) && !state.skippedSteps[s.id])
    .slice(0, 5);

  const activeStep = nextSteps[0] || null;
  const upcomingSteps = nextSteps.slice(1);
  const currentPhaseId = activeStep?.phase || 5;
  const currentPhase = PHASES.find((p) => p.id === currentPhaseId) || PHASES[0];

  const readyOrCloseMinigames = MINIGAMES
    .map((m) => ({ item: m, ev: evaluateMilestone(m) }))
    .filter((x) => !x.ev.done && !x.ev.skipped && (x.ev.readiness === 'ready' || x.ev.readiness === 'close'))
    .slice(0, 4);

  const readyOrCloseBosses = BOSSES
    .map((b) => ({ item: b, ev: evaluateMilestone(b) }))
    .filter((x) => !x.ev.done && !x.ev.skipped && (x.ev.readiness === 'ready' || x.ev.readiness === 'close'))
    .slice(0, 4);

  const isBrandNew = calcTotalLevel(state.skills) <= 35 && calcQuestPoints() === 0;

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">Next up for ${escapeHtml(state.rsn || 'your Ironman')}</h1>
        <p class="page-desc">${escapeHtml(currentPhase.short)}: ${escapeHtml(currentPhase.summary)}</p>
      </div>
      <div class="header-actions">
        ${isBrandNew ? `<button class="btn" data-preset="midgame">Preview mid-game account</button>` : ''}
        <button class="btn" data-nav="skills">Sync account</button>
      </div>
    </header>

    ${renderNotice()}

    ${isBrandNew ? `
      <div class="osrs-parchment section">
        <strong>Starting fresh on Tutorial Island or Lumbridge:</strong> Follow the optimal steps below from the live <a href="${escapeHtml(wikiGuide.sourceUrl)}" target="_blank" rel="noopener noreferrer">OSRS Wiki Optimal Ironman Quest Guide</a>. Grab the 10,000 gp from Stronghold of Security, open Varlamore and Sailing early, and skip slow level 1–30 skill training with quest rewards.
      </div>
    ` : ''}

    <section class="section">
      ${renderActiveStepHero(activeStep)}

      ${upcomingSteps.length ? `
        <div class="section-head" style="margin-top:20px;">
          <h2 class="section-title">Up next after this</h2>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <a class="btn btn-sm btn-ghost" href="${escapeHtml(wikiGuide.sourceUrl)}" target="_blank" rel="noopener noreferrer">
              <span>Wiki guide</span>
              ${ICONS.external}
            </a>
            <button class="btn btn-sm btn-ghost" data-nav="quests">View all ${wikiGuide.steps.length} steps</button>
          </div>
        </div>
        <div class="osrs-window list-window">
          ${upcomingSteps.map((s) => renderStepRow(s, true)).join('')}
        </div>
      ` : ''}
    </section>

    ${renderPhaseStrip(currentPhaseId)}

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Minigames ready or within reach</h2>
        <button class="btn btn-sm btn-ghost" data-nav="minigames">All minigames</button>
      </div>
      ${readyOrCloseMinigames.length ? `
        <div class="grid-2">
          ${readyOrCloseMinigames.map((x) => renderMilestoneCard(x.item, 'minigame')).join('')}
        </div>
      ` : `
        <div class="osrs-window" style="padding:16px 20px;color:var(--text-secondary);">
          No minigames meet your current levels yet. First big unlock is <strong>Tempoross</strong> at 35 Fishing or <strong>Wintertodt</strong> at 50 Firemaking.
        </div>
      `}
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Bosses on your radar</h2>
        <button class="btn btn-sm btn-ghost" data-nav="bosses">All bosses</button>
      </div>
      ${readyOrCloseBosses.length ? `
        <div class="grid-2">
          ${readyOrCloseBosses.map((x) => renderMilestoneCard(x.item, 'boss')).join('')}
        </div>
      ` : `
        <div class="osrs-window" style="padding:16px 20px;color:var(--text-secondary);">
          Focus on early quests and 43 Prayer (Protection Prayers) first. Your first PvM targets open up at <strong>Scurrius</strong> and <strong>Crazy Archaeologist</strong> (Rune Crossbow).
        </div>
      `}
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Ironman upkeep habits</h2>
        <button class="btn btn-sm btn-ghost" id="btn-reset-upkeep">Reset checks</button>
      </div>
      <div class="osrs-window list-window">
        ${UPKEEP_LOOPS.map((u) => {
          const unlocked = (u.reqQuests || []).every(isQuestDone)
            && Object.entries(u.reqSkills || {}).every(([s, r]) => (state.skills[s] || 1) >= r);
          const checked = Boolean(state.upkeepDone[u.id]);
          return `
            <div class="upkeep-row ${checked ? 'is-done' : ''}">
              <button class="osrs-check ${checked ? 'checked' : ''}" data-toggle-upkeep="${u.id}" aria-label="Check ${escapeHtml(u.name)}">
                ${checked ? ICONS.check : ''}
              </button>
              <div style="min-width:0;flex:1;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                  <span style="font-weight:500;color:var(--text-primary);">${escapeHtml(u.name)}</span>
                  <span class="meta-chip">${escapeHtml(u.cadence)}</span>
                  <span class="status-label ${unlocked ? 'ready' : 'locked'}">
                    <span class="dot ${unlocked ? 'dot-green' : 'dot-muted'}"></span>
                    <span>${unlocked ? 'Unlocked' : escapeHtml(u.unlock)}</span>
                  </span>
                </div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${escapeHtml(u.why)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderQuestsView() {
  const search = state.questSearch.trim().toLowerCase();
  const filtered = wikiGuide.steps.filter((s) => {
    if (!search && state.questPhase !== 0 && s.phase !== state.questPhase) return false;
    if (!state.showDoneQuests && (isStepDone(s) || state.skippedSteps[s.id])) return false;
    if (search) {
      const hay = `${s.title} ${s.notes || ''} ${s.location || ''} ${s.skill || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const activePhaseObj = PHASES.find((p) => p.id === state.questPhase);

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">Optimal Ironman quest path</h1>
        <p class="page-desc">
          Parsed from OSRS Wiki rev. <span class="tabular">${wikiGuide.revid}</span> (${wikiGuide.steps.length} quests and training breakpoints). Click any quest for routing notes and live Wiki summary.
        </p>
      </div>
      <div class="header-actions">
        <a class="btn" href="${wikiGuide.sourceUrl}" target="_blank" rel="noopener noreferrer">
          <span>Open Wiki page</span>
          ${ICONS.external}
        </a>
        <button class="btn btn-primary" id="btn-refresh-wiki-main" ${wikiStatus.syncing ? 'disabled' : ''}>
          ${ICONS.refresh}
          <span>${wikiStatus.syncing ? 'Syncing' : 'Refresh live'}</span>
        </button>
      </div>
    </header>

    ${renderNotice()}
    ${renderPhaseStrip(state.questPhase)}

    <div class="filter-bar">
      <input class="input" id="quest-search" type="search" placeholder="Filter quests, skills, or notes" value="${escapeHtml(state.questSearch)}" />
      <button class="btn btn-sm ${state.questPhase === 0 ? 'btn-primary' : ''}" data-select-phase="0">All phases</button>
      <button class="btn btn-sm ${state.showDoneQuests ? 'btn-primary' : ''}" id="btn-toggle-done-quests">
        ${state.showDoneQuests ? 'Hide completed' : 'Show completed'}
      </button>
      <span class="section-sub tabular" style="margin-left:auto;">${filtered.length} steps shown</span>
    </div>

    ${activePhaseObj && !search ? `
      <div class="osrs-parchment section" style="margin-bottom:16px;">
        <strong>${escapeHtml(activePhaseObj.short)} — ${escapeHtml(activePhaseObj.name)}:</strong> ${escapeHtml(activePhaseObj.summary)}
      </div>
    ` : ''}

    <div class="osrs-window list-window">
      ${filtered.length
        ? filtered.map((s) => renderStepRow(s, false)).join('')
        : '<div style="padding:24px;color:var(--text-secondary);">No matching steps in this phase. Select "Show completed" or switch phases above.</div>'}
    </div>
  `;
}

const PAPERDOLL_POS = {
  head: 'grid-column:2;grid-row:1;',
  cape: 'grid-column:1;grid-row:2;',
  neck: 'grid-column:2;grid-row:2;',
  ammo: 'grid-column:3;grid-row:2;',
  weapon: 'grid-column:1;grid-row:3;',
  body: 'grid-column:2;grid-row:3;',
  offhand: 'grid-column:3;grid-row:3;',
  legs: 'grid-column:2;grid-row:4;',
  hands: 'grid-column:1;grid-row:5;',
  feet: 'grid-column:2;grid-row:5;',
  ring: 'grid-column:3;grid-row:5;',
};

const GEAR_LIST_ORDER = ['weapon', 'offhand', 'head', 'body', 'legs', 'neck', 'cape', 'hands', 'feet', 'ring', 'ammo'];

function renderGearView() {
  const styleKey = GEAR_DATA[state.gearStyle] ? state.gearStyle : 'melee';
  const style = GEAR_DATA[styleKey];
  const slotEvals = {};
  for (const s of GEAR_SLOTS) {
    slotEvals[s.id] = evaluateSlot(styleKey, s.id);
  }

  const ownedCount = GEAR_SLOTS.filter((s) => slotEvals[s.id].bestOwned).length;
  const readyCount = GEAR_SLOTS.filter((s) => slotEvals[s.id].current).length;
  const clogCount = Object.keys(state.collectionLog || {}).length;

  const styleStatsItems = styleKey === 'melee'
    ? [`Atk ${state.skills.Attack || 1}`, `Str ${state.skills.Strength || 1}`, `Def ${state.skills.Defence || 1}`]
    : styleKey === 'ranged'
      ? [`Rng ${state.skills.Ranged || 1}`, `Def ${state.skills.Defence || 1}`]
      : [`Mag ${state.skills.Magic || 1}`, `Def ${state.skills.Defence || 1}`, `Pray ${state.skills.Prayer || 1}`];

  const styleMeta = [
    ['melee', 'Melee', 'Attack'],
    ['ranged', 'Ranged', 'Ranged'],
    ['magic', 'Magic', 'Magic'],
  ];

  const paperdollHtml = GEAR_SLOTS.map((slot) => {
    const info = slotEvals[slot.id];
    const display = info.current || info.next;
    const isOwned = Boolean(info.current?.ev.owned);
    const isObtainable = Boolean(info.current && !isOwned);
    const dotClass = isOwned ? 'dot-green' : isObtainable ? 'dot-yellow' : 'dot-red';
    const titleAttr = display
      ? `${slot.label}: ${display.item.name} (${display.ev.statusText})`
      : slot.label;

    return `
      <button
        class="osrs-slot equip-slot ${isOwned ? 'is-owned' : ''}"
        style="${PAPERDOLL_POS[slot.id] || ''}"
        data-open-drawer="gear:${styleKey}:${slot.id}"
        title="${escapeHtml(titleAttr)}"
      >
        <span class="dot ${dotClass} equip-slot-dot"></span>
        ${display
          ? `<div style="${!info.current ? 'opacity:0.45;' : ''}">${renderSprite(wikiIconUrl(display.item.icon), 'osrs-sprite-lg', display.item.name)}</div>`
          : '<span class="equip-slot-empty">—</span>'}
        <span class="equip-slot-label">${escapeHtml(slot.id === 'ammo' ? 'Ammo' : slot.label)}</span>
        <span class="equip-slot-item" style="${!info.current ? 'color:var(--text-muted);' : ''}">
          ${display ? escapeHtml(display.item.name.split(' / ')[0]) : 'None'}
        </span>
      </button>
    `;
  }).join('');

  const listRowsHtml = GEAR_LIST_ORDER.map((slotId) => {
    const info = slotEvals[slotId];
    const { slot, current, next } = info;
    const iconItem = current?.item || next?.item;

    let curStatusHtml = '<span class="status-label locked"><span class="dot dot-red"></span><span>No milestone unlocked yet</span></span>';
    if (current) {
      const isOwned = current.ev.owned;
      const cls = isOwned ? 'done' : 'close';
      const dot = isOwned ? 'dot-green' : 'dot-yellow';
      curStatusHtml = `<span class="status-label ${cls}"><span class="dot ${dot}"></span><span>${escapeHtml(current.ev.statusText)}</span></span>`;
    }

    let nextHtml = `
      <span class="gear-slot-kicker">Next upgrade</span>
      <span class="status-label done"><span class="dot dot-green"></span><span>Top tier on ladder</span></span>
    `;
    if (next) {
      const nextReady = next.ev.status === 'obtainable';
      const nextClose = next.ev.status === 'close';
      const nextSub = nextReady
        ? '<span class="status-label ready"><span class="dot dot-green"></span><span>Obtainable now</span></span>'
        : `<span class="gear-item-meta tabular" style="${nextClose ? 'color:var(--osrs-yellow);' : ''}">${escapeHtml(next.ev.missingLabels.length ? `Needs ${next.ev.missingLabels.slice(0, 3).join(', ')}${next.ev.missingLabels.length > 3 ? ` +${next.ev.missingLabels.length - 3}` : ''}` : next.ev.statusText)}</span>`;

      nextHtml = `
        <span class="gear-slot-kicker">${current ? 'Next upgrade' : 'First target'}</span>
        <div class="gear-item-name">
          <span>${escapeHtml(next.item.name)}</span>
          ${next.item.role ? `<span class="meta-chip">${escapeHtml(next.item.role)}</span>` : ''}
        </div>
        ${nextSub}
      `;
    }

    return `
      <div class="gear-row" data-open-drawer="gear:${styleKey}:${slotId}" tabindex="0" role="button">
        <div class="osrs-slot osrs-icon-slot">
          ${iconItem ? renderSprite(wikiIconUrl(iconItem.icon), 'osrs-sprite', iconItem.name) : ''}
        </div>
        <div class="gear-row-cur">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="gear-slot-kicker">${escapeHtml(slot.label)}</span>
            ${curStatusHtml}
          </div>
          ${current ? `
            <div class="gear-item-name">
              <span>${escapeHtml(current.item.name)}</span>
              ${current.item.role ? `<span class="meta-chip">${escapeHtml(current.item.role)}</span>` : ''}
            </div>
            <div class="gear-item-meta">${escapeHtml(current.item.nuance)}</div>
          ` : `
            <div class="gear-item-name" style="color:var(--text-muted);">Starter shop or quest gear</div>
            <div class="gear-item-meta">Select to view the full ${escapeHtml(slot.label.toLowerCase())} ladder and Ironman shortcuts.</div>
          `}
        </div>
        <div class="gear-row-next">
          ${nextHtml}
        </div>
      </div>
    `;
  }).join('');

  return `
    <header class="page-header" style="margin-bottom:16px;">
      <div>
        <h1 class="page-title">Ironman gear progression</h1>
        <p class="page-desc">
          Best obtainable ${escapeHtml(style.label)} setup for ${escapeHtml(state.rsn || 'your Ironman')}, separating equip levels from Ironman obtainability.
        </p>
      </div>
      ${clogCount > 0 ? `<span class="meta-chip tabular" style="color:var(--status-green);">${clogCount} Collection Log items</span>` : ''}
    </header>

    ${renderNotice()}

    <div class="filter-bar">
      ${styleMeta.map(([key, lbl, skillIcon]) => `
        <button class="btn btn-sm ${styleKey === key ? 'btn-primary' : ''}" data-gear-style="${key}">
          ${renderSprite(skillIconUrl(skillIcon), 'osrs-sprite-sm', '')}
          <span>${lbl}</span>
        </button>
      `).join('')}
      <span class="section-sub meta-inline tabular" style="margin-left:auto;">
        ${styleStatsItems.map((s) => `<span>${s}</span>`).join('')}
        <span>${ownedCount}/11 owned</span>
        <span>${readyCount}/11 unlocked</span>
      </span>
    </div>

    <div class="osrs-parchment gear-guidance">
      <div><strong>${escapeHtml(style.label)} priorities:</strong> ${escapeHtml(style.summary)}</div>
      <div class="gear-guidance-slayer"><strong>Slayer task override:</strong> ${escapeHtml(style.slayerNote)}</div>
    </div>

    <div class="gear-layout">
      <div class="osrs-window equip-panel">
        <div class="section-head" style="margin-bottom:0;">
          <h2 class="section-title">${escapeHtml(style.label)} equipment</h2>
          <span class="section-sub">Select a slot</span>
        </div>
        <div class="equip-grid">
          ${paperdollHtml}
        </div>
        <div class="equip-legend">
          <span class="equip-legend-item"><span class="dot dot-green"></span><span>Owned</span></span>
          <span class="equip-legend-item"><span class="dot dot-yellow"></span><span>Obtainable now</span></span>
          <span class="equip-legend-item"><span class="dot dot-red"></span><span>Locked target</span></span>
        </div>
      </div>

      <div class="osrs-window list-window">
        ${listRowsHtml}
      </div>
    </div>
  `;
}

function renderMinigamesView() {
  const items = MINIGAMES.filter((m) => {
    const ev = evaluateMilestone(m);
    if (state.milestoneFilter === 'ready') return ev.readiness === 'ready';
    if (state.milestoneFilter === 'close') return ev.readiness === 'ready' || ev.readiness === 'close';
    if (state.milestoneFilter === 'core') return m.playstyle === 'core';
    return true;
  });

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">Minigames and skilling breakpoints</h1>
        <p class="page-desc">When to start each Ironman minigame, practical stop points to avoid burnout, and max-efficiency alternatives.</p>
      </div>
    </header>

    ${renderNotice()}

    <div class="filter-bar">
      ${[
        ['all', 'All minigames'],
        ['ready', 'Ready now'],
        ['close', 'Ready or close'],
        ['core', 'Core only'],
      ].map(([val, lbl]) => `
        <button class="btn btn-sm ${state.milestoneFilter === val ? 'btn-primary' : ''}" data-milestone-filter="${val}">${lbl}</button>
      `).join('')}
      <span class="section-sub tabular" style="margin-left:auto;">${items.length} shown</span>
    </div>

    <div class="grid-2">
      ${items.map((m) => renderMilestoneCard(m, 'minigame')).join('')}
    </div>
  `;
}

function renderBossesView() {
  const items = BOSSES.filter((b) => {
    const ev = evaluateMilestone(b);
    if (state.bossFilter === 'ready') return ev.readiness === 'ready';
    if (state.bossFilter === 'close') return ev.readiness === 'ready' || ev.readiness === 'close';
    if (state.bossFilter === 'core') return b.playstyle === 'core';
    return true;
  });

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">Boss readiness</h1>
        <p class="page-desc">Recommended combat levels, prerequisites, target drops, and when to move on. Select any boss for stat comparisons and live Wiki details.</p>
      </div>
    </header>

    ${renderNotice()}

    <div class="filter-bar">
      ${[
        ['all', 'All bosses'],
        ['ready', 'Ready now'],
        ['close', 'Ready or close'],
        ['core', 'Core progression'],
      ].map(([val, lbl]) => `
        <button class="btn btn-sm ${state.bossFilter === val ? 'btn-primary' : ''}" data-boss-filter="${val}">${lbl}</button>
      `).join('')}
      <span class="section-sub tabular" style="margin-left:auto;">${items.length} shown</span>
    </div>

    <div class="grid-2">
      ${items.map((b) => renderMilestoneCard(b, 'boss')).join('')}
    </div>
  `;
}

function renderSkillsView() {
  const combat = calcCombatLevel(state.skills);
  const total = calcTotalLevel(state.skills);
  const qp = calcQuestPoints();
  const caps = wikiGuide.questCapeReqs || {};
  const skillsAtCap = SKILLS_ORDER.filter((s) => caps[s] && (state.skills[s] || 1) >= caps[s]).length;
  const totalCapSkills = SKILLS_ORDER.filter((s) => caps[s]).length;

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">Skills and account sync</h1>
        <p class="page-desc">Sync quests, diaries, skills, and Collection Log drops from RuneProfile, plus Hiscores levels and boss KC from Wise Old Man, or edit any skill directly below.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm btn-ghost" data-preset="fresh">Reset fresh Ironman</button>
        <button class="btn btn-sm" data-preset="midgame">Load mid-game example</button>
        <button class="btn btn-sm" id="btn-export-backup">Export JSON</button>
      </div>
    </header>

    ${renderNotice()}

    <section class="section">
      <div class="osrs-window" style="padding:16px;">
        <form id="sync-form" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <input class="input" id="rsn-input" type="text" placeholder="RuneScape username (RSN)" value="${escapeHtml(pendingSyncRsn ?? state.rsn)}" style="flex:1 1 180px;min-width:0;max-width:100%;" />
          <select class="select" id="mode-select" aria-label="Account mode">
            <option value="ironman" ${state.mode === 'ironman' ? 'selected' : ''}>Ironman</option>
            <option value="hardcore" ${state.mode === 'hardcore' ? 'selected' : ''}>Hardcore Ironman</option>
            <option value="ultimate" ${state.mode === 'ultimate' ? 'selected' : ''}>Ultimate Ironman</option>
          </select>
          <button class="btn btn-primary" type="submit" ${accountSyncing ? 'disabled' : ''}>
            ${ICONS.refresh}
            <span>${accountSyncing ? 'Syncing account' : 'Sync live stats'}</span>
          </button>
          <span class="section-sub" style="margin-left:auto;">${escapeHtml(state.lastSyncLabel)}</span>
        </form>
        <div style="font-size:12px;color:var(--text-muted);margin-top:10px;line-height:1.5;max-width:68ch;">
          <strong>Auto-syncing quests &amp; gear:</strong> Install the free <a href="https://runeprofile.com/" target="_blank" rel="noopener noreferrer">RuneProfile</a> plugin from the RuneLite Plugin Hub and log in once to auto-sync quests, diaries, and Collection Log drops — or select any quest in <em>Quest path</em> to mark all steps up to it complete in one click.
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Skills grid (vs. live Quest Cape targets)</h2>
        <span class="section-sub meta-inline tabular">
          <span>Combat ${combat}</span>
          <span>Total ${total}</span>
          <span>${qp} QP</span>
          <span>${skillsAtCap}/${totalCapSkills} quest caps met</span>
        </span>
      </div>

      <div class="osrs-window skills-grid">
        ${SKILLS_ORDER.map((skill) => {
          const val = state.skills[skill] || 1;
          const cap = caps[skill];
          const met = cap ? val >= cap : false;
          return `
            <div class="osrs-slot skill-cell">
              <div class="skill-cell-name">
                ${renderSprite(skillIconUrl(skill), 'osrs-sprite-sm', '')}
                <span>${skill}</span>
              </div>
              <div class="skill-cell-lvl">
                <input
                  class="skill-input"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  maxlength="2"
                  value="${val}"
                  data-skill-input="${skill}"
                  aria-label="${skill} level"
                />
                ${cap ? `<span class="skill-cap tabular ${met ? 'met' : ''}">/${cap}</span>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderDrawer() {
  if (!activeDrawer) return '<div class="drawer-backdrop"></div>';

  const { type, id } = activeDrawer;
  let item = null;
  let wikiTitle = null;
  let wikiUrl = null;
  let bodyHtml = '';

  if (type === 'minigame') {
    item = MINIGAMES.find((m) => m.id === id);
    if (!item) return '';
    const ev = evaluateMilestone(item);
    wikiTitle = item.wikiTitle;
    wikiUrl = `https://oldschool.runescape.wiki/w/${item.wikiTitle}`;
    bodyHtml = `
      <div class="drawer-section">
        <div class="drawer-label">Requirements</div>
        <div class="req-list">
          ${ev.checks.length ? ev.checks.map((c) => `<span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>`).join('') : '<span class="req-pill met">No hard requirements</span>'}
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Why it matters for ironmen</div>
        <p class="milestone-copy">${escapeHtml(item.whyItMatters)}</p>
      </div>

      <div class="osrs-parchment">
        <strong>Practical stop point:</strong> ${escapeHtml(item.practicalStop)}
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Max-efficiency alternative</div>
        <p class="milestone-copy">${escapeHtml(item.sweatyStop)}</p>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Key rewards</div>
        <ul class="bullet-list">
          ${item.keyRewards.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Ironman note</div>
        <p class="milestone-copy">${escapeHtml(item.tip)}</p>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" data-toggle-milestone-done="${item.id}">${ev.done ? 'Mark incomplete' : 'Mark complete'}</button>
        <button class="btn" data-toggle-milestone-skip="${item.id}">${ev.skipped ? 'Unskip' : 'Skip for my route'}</button>
      </div>
    `;
  } else if (type === 'boss') {
    item = BOSSES.find((b) => b.id === id);
    if (!item) return '';
    const ev = evaluateMilestone(item);
    wikiTitle = item.wikiTitle;
    wikiUrl = `https://oldschool.runescape.wiki/w/${item.wikiTitle}`;
    bodyHtml = `
      <div class="drawer-section">
        <div class="drawer-label">Unlock requirements</div>
        <div class="req-list">
          ${ev.checks.length ? ev.checks.map((c) => `<span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>`).join('') : '<span class="req-pill met">No hard requirements</span>'}
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Comfortable combat stats vs. yours</div>
        <div class="req-list">
          ${ev.combatChecks.map((c) => `<span class="req-pill ${c.status} tabular">${escapeHtml(c.label)} (you: ${c.cur})</span>`).join('')}
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Why do this boss</div>
        <p class="milestone-copy">${escapeHtml(item.whyItMatters)}</p>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Recommended gear setup</div>
        <ul class="bullet-list">
          ${item.keyGear.map((g) => `<li>${escapeHtml(g)}</li>`).join('')}
        </ul>
      </div>

      <div class="drawer-section">
        <div class="drawer-label">Target drops</div>
        <ul class="bullet-list">
          ${item.targetDrops.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
        </ul>
      </div>

      <div class="osrs-parchment">
        <strong>When to leave:</strong> ${escapeHtml(item.stopRule)}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" data-toggle-milestone-done="${item.id}">${ev.done ? 'Mark incomplete' : 'Mark complete'}</button>
        <button class="btn" data-toggle-milestone-skip="${item.id}">${ev.skipped ? 'Unskip' : 'Skip for my route'}</button>
      </div>
    `;
  } else if (type === 'quest') {
    item = wikiGuide.steps.find((s) => s.id === id);
    if (!item) return '';
    const done = isStepDone(item);
    wikiTitle = item.canonical;
    wikiUrl = item.wikiUrl;
    bodyHtml = `
      <div class="drawer-section">
        <div class="drawer-label">Optimal order position</div>
        <div class="req-list">
          <span class="meta-chip tabular">Step #${item.order}</span>
          <span class="meta-chip">Phase ${item.phase}</span>
          ${item.qp > 0 ? `<span class="meta-chip tabular">+${item.qp} QP</span>` : ''}
          ${item.location ? `<span class="meta-chip">${escapeHtml(item.location)}</span>` : ''}
        </div>
      </div>

      ${(item.levelGains || []).length ? `
        <div class="drawer-section">
          <div class="drawer-label">Expected level milestones after quest</div>
          <div class="req-list">
            ${item.levelGains.map((g) => `<span class="req-pill met tabular">${g.level} ${escapeHtml(g.skill)}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      ${!done && item.kind === 'partial' && isQuestInProgress(item.canonical) ? `
        <div style="font-size:12px;color:var(--osrs-yellow);line-height:1.5;">
          This quest is currently in progress in RuneProfile. Check this partial step off manually once you finish the notes below, or it will auto-complete when the full quest is finished.
        </div>
      ` : ''}

      ${isUntrackedStep(item) ? `
        <div style="font-size:12px;color:var(--text-muted);line-height:1.5;">
          RuneProfile does not expose this step via OSRS quest varbits. Check it off once completed—your manual check is preserved across future account syncs.
        </div>
      ` : ''}

      ${item.notesBlocks?.length || item.notes ? `
        <div class="osrs-parchment">
          ${renderNoteBlocks(item)}
        </div>
      ` : ''}

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" data-toggle-step="${item.id}">${done ? 'Mark incomplete' : 'Mark complete'}</button>
        <button class="btn" data-skip-step="${item.id}">${state.skippedSteps[item.id] ? 'Unskip' : 'Skip step'}</button>
        ${item.order > 1 ? `<button class="btn btn-ghost" data-mark-up-to="${item.order}">Mark all up to #${item.order} complete</button>` : ''}
      </div>
    `;
  } else if (type === 'gear') {
    const [styleKey, slotId] = String(id || '').split(':');
    const style = GEAR_DATA[styleKey];
    if (!style || !style.slots[slotId]) return '';
    const info = evaluateSlot(styleKey, slotId);
    const headerIcon = info.current?.item.icon || info.next?.item.icon || null;
    item = {
      name: `${style.label} — ${info.slot.label}`,
      category: `Ironman upgrade ladder (${info.tiers.length} tiers)`,
      icon: headerIcon,
    };
    bodyHtml = `
      ${slotId === 'head' ? `
        <div class="osrs-parchment">
          <strong>Slayer task override:</strong> ${escapeHtml(style.slayerNote)}
        </div>
      ` : ''}

      <div style="display:flex;flex-direction:column;gap:12px;">
        ${info.tiers.map((t) => {
          const isCurrent = info.current?.item.id === t.item.id;
          const dotClass = t.ev.status === 'owned' ? 'dot-green'
            : t.ev.status === 'obtainable' ? 'dot-green'
            : t.ev.status === 'close' ? 'dot-yellow'
            : 'dot-red';
          const statusCls = t.ev.status === 'owned' ? 'done'
            : t.ev.status === 'obtainable' ? 'ready'
            : t.ev.status === 'close' ? 'close'
            : 'locked';
          const itemWiki = `https://oldschool.runescape.wiki/w/${t.item.wikiTitle}`;

          return `
            <div class="osrs-slot gear-tier-card ${isCurrent ? 'is-best' : ''}">
              <div class="gear-tier-head">
                <div class="gear-tier-title">
                  <div class="osrs-slot osrs-icon-slot">
                    ${renderSprite(wikiIconUrl(t.item.icon), 'osrs-sprite', t.item.name)}
                  </div>
                  <div style="min-width:0;">
                    <div class="gear-item-name">
                      <span>${escapeHtml(t.item.name)}</span>
                      ${t.item.role ? `<span class="meta-chip">${escapeHtml(t.item.role)}</span>` : ''}
                    </div>
                    <span class="status-label ${statusCls}" style="margin-top:2px;">
                      <span class="dot ${dotClass}"></span>
                      <span>${escapeHtml(t.ev.statusText)}${isCurrent && !t.ev.owned ? ' · Best for stats' : ''}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div class="gear-req-row">
                <span class="gear-req-label">Equip requirements</span>
                <div class="req-list">
                  ${t.ev.equipChecks.length
                    ? t.ev.equipChecks.map((c) => `<span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>`).join('')
                    : '<span class="req-pill met">No equip reqs</span>'}
                </div>
              </div>

              <div class="gear-req-row">
                <span class="gear-req-label">Ironman obtainability</span>
                <div class="req-list">
                  ${t.ev.obtainChecks.length
                    ? t.ev.obtainChecks.map((c) => `<span class="req-pill ${c.status} tabular">${escapeHtml(c.label)}</span>`).join('')
                    : '<span class="req-pill met">Shop or early drop</span>'}
                </div>
              </div>

              <div style="font-size:12px;color:var(--text-primary);line-height:1.5;">
                <strong>How to get:</strong> ${escapeHtml(t.item.source)}
              </div>
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.5;">
                <strong>Tip:</strong> ${escapeHtml(t.item.nuance)}
              </div>

              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:4px;">
                <button class="btn btn-sm ${t.ev.owned ? '' : 'btn-primary'}" data-toggle-gear-owned="${t.item.id}">
                  ${t.ev.owned ? 'Remove owned' : 'Mark owned'}
                </button>
                <a class="btn btn-sm btn-ghost" href="${escapeHtml(itemWiki)}" target="_blank" rel="noopener noreferrer">
                  <span>Wiki</span>
                  ${ICONS.external}
                </a>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const cached = wikiTitle ? wikiSummaryCache.get(wikiTitle) : null;
  let liveWikiHtml = '';
  if (cached?.loading) {
    liveWikiHtml = '<div style="font-size:12px;color:var(--text-muted);">Fetching live summary from OSRS Wiki...</div>';
  } else if (cached?.data) {
    const edited = cached.data.lastModified ? new Date(cached.data.lastModified).toLocaleDateString() : null;
    liveWikiHtml = `
      <div class="osrs-slot" style="padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
          <span class="drawer-label" style="color:var(--osrs-yellow);">Live OSRS Wiki extract</span>
          ${edited ? `<span class="tabular" style="font-size:11px;color:var(--text-muted);">Edited ${edited}</span>` : ''}
        </div>
        <p class="milestone-copy" style="font-size:12px;">${escapeHtml(cached.data.extract || 'No summary text returned.')}</p>
      </div>
    `;
  } else if (cached?.error) {
    liveWikiHtml = `<div style="font-size:12px;color:var(--text-muted);">Live Wiki preview unavailable here (${escapeHtml(cached.error)}). Use the Wiki link below for the full page.</div>`;
  }

  return `
    <div class="drawer-backdrop open ${drawerJustOpened ? 'is-entering' : ''}" id="drawer-backdrop">
      <aside class="osrs-window drawer" role="dialog" aria-label="${escapeHtml(item.name || item.title)}">
        <div class="drawer-head">
          <div class="milestone-head-left" style="align-items:center;">
            ${item.icon ? `
              <div class="osrs-slot osrs-icon-slot">
                ${renderSprite(wikiIconUrl(item.icon), 'osrs-sprite', item.name || item.title)}
              </div>
            ` : ''}
            <div style="min-width:0;">
              <h2 class="drawer-title">${escapeHtml(item.name || item.title)}</h2>
              <div class="milestone-sub">${type === 'quest' ? 'Optimal Ironman quest guide' : escapeHtml(item.category || item.tier)}</div>
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" id="btn-close-drawer" aria-label="Close panel">${ICONS.x}</button>
        </div>

        ${bodyHtml}
        ${liveWikiHtml}

        ${wikiUrl ? `
          <div style="margin-top:auto;padding-top:12px;border-top:1px solid var(--hairline);">
            <a class="btn" href="${escapeHtml(wikiUrl)}" target="_blank" rel="noopener noreferrer" style="width:100%;">
              <span>Open full guide on OSRS Wiki</span>
              ${ICONS.external}
            </a>
          </div>
        ` : ''}
      </aside>
    </div>
  `;
}

function renderNotice() {
  if (!wikiStatus.notice) return '';
  return `
    <div class="osrs-panel notice ${wikiStatus.notice.type}">
      <span>${escapeHtml(wikiStatus.notice.text)}</span>
      <button class="btn btn-sm btn-ghost" id="btn-dismiss-notice" aria-label="Dismiss">${ICONS.x}</button>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  let mainHtml = '';
  if (state.tab === 'next') mainHtml = renderNextUpView();
  else if (state.tab === 'quests') mainHtml = renderQuestsView();
  else if (state.tab === 'gear') mainHtml = renderGearView();
  else if (state.tab === 'minigames') mainHtml = renderMinigamesView();
  else if (state.tab === 'bosses') mainHtml = renderBossesView();
  else if (state.tab === 'skills') mainHtml = renderSkillsView();

  root.innerHTML = `
    <div class="app-shell">
      ${renderSidebar()}
      <main class="main">${mainHtml}</main>
    </div>
    ${renderDrawer()}
  `;

  drawerJustOpened = false;
  document.body.style.overflow = activeDrawer ? 'hidden' : '';

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      state.tab = el.getAttribute('data-nav');
      saveState();
      render();
      window.scrollTo({ top: 0 });
    });
  });

  document.querySelectorAll('[data-select-phase]').forEach((el) => {
    el.addEventListener('click', () => {
      state.questPhase = Number(el.getAttribute('data-select-phase'));
      if (state.tab !== 'quests') state.tab = 'quests';
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-toggle-step]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleStepDone(el.getAttribute('data-toggle-step'));
    });
  });

  document.querySelectorAll('[data-skip-step]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleStepSkip(el.getAttribute('data-skip-step'));
    });
  });

  document.querySelectorAll('[data-mark-up-to]').forEach((el) => {
    el.addEventListener('click', () => {
      markStepsUpTo(Number(el.getAttribute('data-mark-up-to')));
    });
  });

  document.querySelectorAll('[data-expand-step]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-expand-step');
      if (expandedSteps.has(id)) expandedSteps.delete(id);
      else expandedSteps.add(id);
      render();
    });
  });

  document.querySelectorAll('[data-open-drawer]').forEach((el) => {
    const trigger = () => {
      const raw = el.getAttribute('data-open-drawer') || '';
      const idx = raw.indexOf(':');
      if (idx === -1) return;
      openDrawer(raw.slice(0, idx), raw.slice(idx + 1));
    };
    el.addEventListener('click', trigger);
    if (el.hasAttribute('tabindex')) {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });
    }
  });

  document.querySelectorAll('[data-gear-style]').forEach((el) => {
    el.addEventListener('click', () => {
      state.gearStyle = el.getAttribute('data-gear-style');
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-toggle-gear-owned]').forEach((el) => {
    el.addEventListener('click', () => {
      toggleGearOwned(el.getAttribute('data-toggle-gear-owned'));
    });
  });

  document.querySelectorAll('[data-toggle-milestone-done]').forEach((el) => {
    el.addEventListener('click', () => toggleMilestoneDone(el.getAttribute('data-toggle-milestone-done')));
  });

  document.querySelectorAll('[data-toggle-milestone-skip]').forEach((el) => {
    el.addEventListener('click', () => toggleMilestoneSkip(el.getAttribute('data-toggle-milestone-skip')));
  });

  document.querySelectorAll('[data-toggle-upkeep]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-toggle-upkeep');
      if (state.upkeepDone[id]) delete state.upkeepDone[id];
      else state.upkeepDone[id] = true;
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-milestone-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      state.milestoneFilter = el.getAttribute('data-milestone-filter');
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-boss-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      state.bossFilter = el.getAttribute('data-boss-filter');
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-preset]').forEach((el) => {
    el.addEventListener('click', () => applyPreset(el.getAttribute('data-preset')));
  });

  document.querySelectorAll('.skill-cell').forEach((cell) => {
    cell.addEventListener('click', (e) => {
      if (e.target.matches('input')) return;
      const input = cell.querySelector('.skill-input');
      if (input) {
        input.focus();
        input.select();
      }
    });
  });

  document.querySelectorAll('[data-skill-input]').forEach((input) => {
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => {
      const cleaned = input.value.replace(/\D+/g, '').slice(0, 2);
      if (input.value !== cleaned) input.value = cleaned;
    });
    input.addEventListener('change', () => {
      const skill = input.getAttribute('data-skill-input');
      const v = Math.max(1, Math.min(99, parseInt(input.value, 10) || 1));
      state.skills[skill] = v;
      state.lastSyncLabel = 'Manual edit';
      saveState();
      render();
    });
  });

  const questSearch = document.getElementById('quest-search');
  if (questSearch) {
    questSearch.addEventListener('input', (e) => {
      state.questSearch = e.target.value;
      const pos = e.target.selectionStart;
      saveState();
      render();
      const again = document.getElementById('quest-search');
      if (again) {
        again.focus();
        again.setSelectionRange(pos, pos);
      }
    });
  }

  document.getElementById('btn-toggle-done-quests')?.addEventListener('click', () => {
    state.showDoneQuests = !state.showDoneQuests;
    saveState();
    render();
  });

  document.getElementById('btn-reset-upkeep')?.addEventListener('click', () => {
    state.upkeepDone = {};
    saveState();
    render();
  });

  ['btn-refresh-wiki', 'btn-refresh-wiki-mobile', 'btn-refresh-wiki-main'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => refreshWikiGuide(false));
  });

  document.getElementById('btn-dismiss-notice')?.addEventListener('click', () => {
    wikiStatus.notice = null;
    render();
  });

  document.getElementById('btn-close-drawer')?.addEventListener('click', closeDrawer);
  document.getElementById('drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'drawer-backdrop') closeDrawer();
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', exportBackup);

  const syncForm = document.getElementById('sync-form');
  if (syncForm) {
    syncForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const rsn = document.getElementById('rsn-input')?.value || '';
      const mode = document.getElementById('mode-select')?.value || 'ironman';
      handleAccountSync(rsn, mode);
    });
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeDrawer) closeDrawer();
});

// Initial render + background live Wiki check if cache is older than 24h
render();
const ageMs = Date.now() - new Date(wikiGuide.fetchedAt || 0).getTime();
if (!wikiGuide.liveSynced || ageMs > 24 * 60 * 60 * 1000) {
  refreshWikiGuide(true);
}
