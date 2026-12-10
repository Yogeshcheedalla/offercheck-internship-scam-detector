// OfferCheck rule engine. Pure functions only: no database, no network.
// Every rule has a weight (how much it adds to the 0-100 risk score) and a plain-language
// explanation, so a student can see WHY a posting scored the way it did.

const FREE_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'rediffmail.com',
  'ymail.com',
  'proton.me',
  'protonmail.com',
];
const SUSPICIOUS_TLDS = ['xyz', 'top', 'click', 'buzz', 'icu', 'work', 'loan', 'shop', 'monster', 'rest'];

// Brands that scammers like to imitate, with the domains the real company uses.
const BRANDS = {
  google: ['google.com', 'careers.google.com'],
  amazon: ['amazon.com', 'amazon.in', 'amazon.jobs'],
  microsoft: ['microsoft.com'],
  infosys: ['infosys.com'],
  tcs: ['tcs.com'],
  wipro: ['wipro.com'],
  accenture: ['accenture.com'],
  flipkart: ['flipkart.com'],
  razorpay: ['razorpay.com'],
};

// Rough monthly internship stipend bands in INR. These are heuristics, not facts about any one company.
const PAY = { suspicious: 60000, veryHigh: 100000 };

const hostOf = (value) => {
  if (!value) return '';
  const cleaned = String(value)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '');
  return cleaned.split(/[/?#]/)[0];
};
const emailDomain = (email) => (email && email.includes('@') ? email.split('@').pop().trim().toLowerCase() : '');
const registrable = (host) => host.split('.').slice(-2).join('.');

const rules = [
  {
    id: 'FEE_REQUESTED',
    weight: 40,
    title: 'Asks you to pay money',
    explain:
      'Real employers do not charge candidates for registration, training, kits, security deposits or processing.',
    advice: 'Do not pay. Legitimate internships pay you, not the other way round.',
    test: ({ text }) => {
      const m =
        text.match(
          /(registration|security|training|kit|processing|onboarding|refundable|laptop|verification)\s*(fee|fees|deposit|charges?|amount)/i
        ) || text.match(/pay\s*(rs\.?|inr|₹)?\s*\d[\d,]*\s*(to|for)\s*(confirm|start|join|reserve|book)/i);
      return m ? m[0] : null;
    },
  },
  {
    id: 'PROFILE_ASK',
    weight: 18,
    title: 'Asks for Aadhaar, PAN or bank details before an offer',
    explain:
      'Real employers do not ask for Aadhaar, PAN, bank account details, a cancelled cheque or a photo of ID before there is an offer or joining date.',
    advice: 'Do not share identity or bank documents before receiving a verified offer letter.',
    test: ({ text }) => {
      if (/(after\s+(joining|offer|receiving\s+an?\s+offer)|on\s+joining|joining\s+date)/i.test(text)) {
        return null;
      }
      const m = text.match(
        /(aadhaar\s*(number|card|uid|details)|pan\s*(card|number|details)|bank\s*account\s*(details|number)|cancelled\s*cheque|photo\s*of\s*(your\s*)?(id|aadhaar|pan))/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'PAY_AFTER_SELECTION',
    weight: 15,
    title: '"Pay after selection" style wording',
    explain: 'A fee that is requested only after you are "selected" is a common way to make the scam feel legitimate.',
    advice: 'Treat any payment request after an offer as a red flag and verify the company independently.',
    test: ({ text }) => (text.match(/pay\s*(only\s*)?after\s*(selection|placement|getting|joining)/i) || [])[0] || null,
  },
  {
    id: 'GUARANTEED_OUTCOME',
    weight: 20,
    title: 'Guaranteed job or placement',
    explain: 'Nobody can honestly guarantee a job or placement before an interview.',
    advice: 'Look for a real interview process and a named hiring team.',
    test: ({ text }) =>
      (text.match(/(100\s*%|guaranteed|assured)\s*(job|placement|offer|ppo|selection)/i) || [])[0] || null,
  },
  {
    id: 'FREE_EMAIL_CONTACT',
    weight: 15,
    title: 'Contact uses a free email address',
    explain: 'Companies normally contact candidates from their own domain, not a free Gmail or Yahoo account.',
    advice: 'Ask for an email from the company domain and check it matches the official website.',
    test: ({ contactEmail }) => {
      const d = emailDomain(contactEmail);
      return d && FREE_EMAIL_DOMAINS.includes(d) ? d : null;
    },
  },
  {
    id: 'EMAIL_DOMAIN_MISMATCH',
    weight: 12,
    title: 'Email domain does not match the company website',
    explain: 'The email comes from a different domain than the website the posting points to.',
    advice: 'Open the official website yourself and compare the careers contact there.',
    test: ({ contactEmail, website }) => {
      const d = emailDomain(contactEmail);
      const h = hostOf(website);
      if (!d || !h || FREE_EMAIL_DOMAINS.includes(d)) return null;
      return registrable(d) !== registrable(h) ? `${d} vs ${h}` : null;
    },
  },
  {
    id: 'OFF_PLATFORM_CONTACT',
    weight: 12,
    title: 'Pushes you to WhatsApp or Telegram',
    explain: 'Moving the conversation to a private chat app early makes it hard to verify who you are talking to.',
    advice: 'Ask for an official email thread and a video or phone interview with a named person.',
    test: ({ text }) =>
      (text.match(/(whats\s?app|telegram|signal)\s*(only|us|me|number|group|at|on|:)/i) ||
        text.match(/(dm|message)\s*(me|us)\s*on\s*(whats\s?app|telegram)/i) ||
        [])[0] || null,
  },
  {
    id: 'UNREALISTIC_PAY',
    weight: 20,
    title: 'Pay is unusually high for the role',
    explain: 'Entry-level internship stipends far above the usual market range are a common bait.',
    advice: 'Compare with similar roles and ask what the stipend is based on.',
    test: ({ stipend, text, role }) => {
      if (!stipend) return null;
      const entry = /(intern|trainee|fresher|entry)/i.test(`${role || ''} ${text}`);
      if (entry && stipend >= PAY.veryHigh) return `Rs ${stipend}/month for an entry-level role`;
      return null;
    },
    // A softer middle band is handled by a second rule so each reason is explained separately.
  },
  {
    id: 'HIGH_PAY_FOR_INTERN',
    weight: 8,
    title: 'Pay is on the high side for an internship',
    explain: 'Some good companies do pay this much, but it is rare enough to double check.',
    advice: 'Check the company on LinkedIn and its official careers page.',
    test: ({ stipend, text, role }) => {
      if (!stipend) return null;
      const entry = /(intern|trainee|fresher|entry)/i.test(`${role || ''} ${text}`);
      return entry && stipend >= PAY.suspicious && stipend < PAY.veryHigh ? `Rs ${stipend}/month` : null;
    },
  },
  {
    id: 'URGENCY_PRESSURE',
    weight: 8,
    title: 'Pressure to act quickly',
    explain: 'Urgency stops you from checking the company properly.',
    advice: 'A real opportunity will still be there after you spend an hour verifying it.',
    test: ({ text }) =>
      (text.match(
        /(limited\s*seats?|apply\s*(immediately|now|today)|last\s*chance|only\s*\d+\s*(seats|slots)|hurry|today\s*only)/i
      ) || [])[0] || null,
  },
  {
    id: 'NO_COMPANY_IDENTITY',
    weight: 15,
    title: 'No company name or website',
    explain: 'You cannot verify an employer you cannot name.',
    advice: 'Ask for the registered company name and check it on the MCA website or LinkedIn.',
    test: ({ company, website }) => (!company && !website ? 'missing' : null),
  },
  {
    id: 'SUSPICIOUS_TLD',
    weight: 10,
    title: 'Website uses a domain ending often seen in scams',
    explain: 'Cheap domain endings such as .xyz or .top are used a lot by throwaway sites.',
    advice: 'Search for the company by name and see whether it has an established website.',
    test: ({ website }) => {
      const h = hostOf(website);
      const tld = h.split('.').pop();
      return h && SUSPICIOUS_TLDS.includes(tld) ? h : null;
    },
  },
  {
    id: 'LOOKALIKE_DOMAIN',
    weight: 25,
    title: 'Website or email imitates a well-known brand',
    explain: "The domain contains a famous company name but is not that company's real domain.",
    advice: 'Type the real company address yourself instead of following the link.',
    test: ({ website, contactEmail }) => {
      const hosts = [hostOf(website), emailDomain(contactEmail)].filter(Boolean);
      for (const h of hosts) {
        for (const [brand, real] of Object.entries(BRANDS)) {
          if (h.includes(brand) && !real.some((r) => h === r || h.endsWith(`.${r}`))) return `${h} imitates ${brand}`;
        }
      }
      return null;
    },
  },
  {
    id: 'VAGUE_POSTING',
    weight: 8,
    title: 'Very little detail about the work',
    explain: 'Real postings describe what you will build or learn.',
    advice: 'Ask for the team, the tech stack and a sample first-month task.',
    test: ({ text }) => {
      const hasDuties = /(responsibilit|you will|work on|build|develop|design|test|learn)/i.test(text);
      return text.trim().length < 200 || !hasDuties ? 'short or no duties listed' : null;
    },
  },
];

const VERDICTS = [
  { max: 24, level: 'low', label: 'Looks fine, still verify' },
  { max: 54, level: 'medium', label: 'Be careful' },
  { max: 100, level: 'high', label: 'Likely a scam' },
];

function verdictFor(score) {
  return VERDICTS.find((v) => score <= v.max);
}

// input: { text, company?, website?, contactEmail?, stipend?, role?, reportCount? }
function evaluate(input) {
  const data = { ...input, text: input.text || '' };
  const flags = [];
  for (const rule of rules) {
    const evidence = rule.test(data);
    if (evidence) {
      flags.push({
        id: rule.id,
        title: rule.title,
        weight: rule.weight,
        evidence: String(evidence).slice(0, 160),
        explain: rule.explain,
        advice: rule.advice,
      });
    }
  }
  const reports = Number(input.reportCount) || 0;
  if (reports > 0) {
    flags.push({
      id: 'COMMUNITY_REPORTS',
      title: `Reported by ${reports} other student${reports === 1 ? '' : 's'}`,
      weight: Math.min(30, reports * 10),
      evidence: `${reports} report(s)`,
      explain: 'Other OfferCheck users reported this company.',
      advice: 'Read the report categories below before you share any details.',
    });
  }
  const score = Math.min(
    100,
    flags.reduce((sum, f) => sum + f.weight, 0)
  );
  const verdict = verdictFor(score);
  flags.sort((a, b) => b.weight - a.weight);
  return { score, level: verdict.level, verdict: verdict.label, flags };
}

const normalizeCompany = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|llp|inc|technologies|technology|solutions)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

module.exports = { evaluate, rules, verdictFor, normalizeCompany, hostOf, emailDomain };
