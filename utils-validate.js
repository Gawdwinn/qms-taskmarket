import { LIMITS, CATEGORIES } from "./config.js";
import { byteLength, parseUnits } from "./utils-format.js";

const trim = (v) => (typeof v === "string" ? v.trim() : "");

/** Single place where challenge text is normalised before storage / chain. */
export function normaliseChallengeInput(raw) {
  return {
    title: trim(raw.title),
    category: trim(raw.category),
    description: trim(raw.description),
    objective: trim(raw.objective),
    inputData: trim(raw.inputData),
    constraints: trim(raw.constraints),
    expectedOutput: trim(raw.expectedOutput),
    deadline: trim(raw.deadline), // yyyy-mm-dd or ""
    rewardAsset: trim(raw.rewardAsset),
    rewardAmount: trim(raw.rewardAmount),
    escrow: Boolean(raw.escrow),
  };
}

/** @returns {Record<string,string>} field -> message (empty object = valid) */
export function validateChallenge(input, now = Date.now()) {
  const e = {};
  if (!input.title) e.title = "Give your challenge a title.";
  else if (input.title.length > LIMITS.titleMax) e.title = `Keep the title under ${LIMITS.titleMax} characters.`;

  if (!CATEGORIES.includes(input.category)) e.category = "Choose a category.";

  if (input.description.length < LIMITS.descriptionMin)
    e.description = `Describe the problem in at least ${LIMITS.descriptionMin} characters.`;
  else if (input.description.length > LIMITS.descriptionMax)
    e.description = `Keep the description under ${LIMITS.descriptionMax} characters.`;

  for (const f of ["objective", "inputData", "constraints", "expectedOutput"]) {
    if (input[f].length > LIMITS.fieldMax) e[f] = `Keep this under ${LIMITS.fieldMax} characters.`;
  }

  if (input.deadline) {
    const t = new Date(`${input.deadline}T23:59:59`).getTime();
    if (Number.isNaN(t)) e.deadline = "Enter a valid date.";
    else if (t <= now) e.deadline = "Pick a date in the future.";
  }

  if (input.rewardAmount) {
    try {
      const v = parseUnits(input.rewardAmount, 18);
      if (v === 0n && input.escrow) e.rewardAmount = "Escrow needs an amount above zero.";
    } catch (err) {
      e.rewardAmount = err.message;
    }
  } else if (input.escrow) {
    e.rewardAmount = "Enter the amount to lock in escrow.";
  }

  if (input.escrow) {
    if (input.rewardAsset !== "QMS") e.rewardAsset = "Escrow holds native QMS only.";
    if (!input.deadline) e.deadline = "Escrowed challenges need a deadline.";
  }

  if (!e.description && !Object.keys(e).length) {
    const details = JSON.stringify(detailsPayload(input));
    if (byteLength(details) > LIMITS.detailsBytesMax) e.description = "The challenge text is too long to store on-chain.";
  }
  return e;
}

/** The JSON stored in the on-chain `details` string. */
export function detailsPayload(c) {
  const out = { description: c.description };
  for (const k of ["objective", "inputData", "constraints", "expectedOutput"]) if (c[k]) out[k] = c[k];
  return out;
}

export function normaliseSubmissionInput(raw) {
  return { solution: trim(raw.solution), supporting: trim(raw.supporting), link: trim(raw.link) };
}

export function validateSubmission(input) {
  const e = {};
  if (input.solution.length < LIMITS.solutionMin) e.solution = `Describe your approach in at least ${LIMITS.solutionMin} characters.`;
  else if (input.solution.length > LIMITS.solutionMax) e.solution = `Keep it under ${LIMITS.solutionMax} characters.`;
  if (input.supporting.length > LIMITS.fieldMax) e.supporting = `Keep this under ${LIMITS.fieldMax} characters.`;
  if (input.link) {
    try {
      const u = new URL(input.link);
      if (!["http:", "https:"].includes(u.protocol)) throw new Error();
    } catch {
      e.link = "Enter a full link starting with https://";
    }
  }
  return e;
}

/** What gets written on-chain / stored as the submission body. */
export function submissionContent(s) {
  let out = s.solution;
  if (s.supporting) out += `\n\n— Supporting information —\n${s.supporting}`;
  if (s.link) out += `\n\n— Link —\n${s.link}`;
  return out;
}
