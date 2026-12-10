const { evaluate, normalizeCompany } = require('../src/engine/rules');

const good = {
  company: 'Razorpay',
  website: 'https://razorpay.com/careers',
  contactEmail: 'campus@razorpay.com',
  role: 'Backend Engineering Intern',
  stipend: 40000,
  text: 'You will build and test REST APIs in Java with the payments team, work on code reviews, and learn how production systems are monitored. Responsibilities include writing unit tests and fixing bugs. Apply through our careers page.',
};
const ids = (r) => r.flags.map((f) => f.id);

describe('evaluate', () => {
  test('a normal posting scores low with no flags', () => {
    const r = evaluate(good);
    expect(r.score).toBe(0);
    expect(r.level).toBe('low');
    expect(r.flags).toEqual([]);
  });
  test('detects a registration fee', () => {
    const r = evaluate({ ...good, text: `${good.text} A refundable security deposit of Rs 2000 is required.` });
    expect(ids(r)).toContain('FEE_REQUESTED');
    expect(r.score).toBeGreaterThanOrEqual(40);
  });
  test('detects "pay after selection" and guaranteed placement', () => {
    const r = evaluate({ ...good, text: `${good.text} 100% placement guaranteed. Pay after selection.` });
    expect(ids(r)).toEqual(expect.arrayContaining(['PAY_AFTER_SELECTION', 'GUARANTEED_OUTCOME']));
  });
  test('flags a free email, and a mismatch with the website', () => {
    expect(ids(evaluate({ ...good, contactEmail: 'hr.razorpay@gmail.com' }))).toContain('FREE_EMAIL_CONTACT');
    const mismatch = evaluate({ ...good, contactEmail: 'jobs@other-company.in' });
    expect(ids(mismatch)).toContain('EMAIL_DOMAIN_MISMATCH');
    expect(ids(mismatch)).not.toContain('FREE_EMAIL_CONTACT');
  });
  test('matching email and website domain is not flagged', () => {
    expect(ids(evaluate({ ...good, contactEmail: 'hr@careers.razorpay.com' }))).not.toContain('EMAIL_DOMAIN_MISMATCH');
  });
  test('flags a lookalike brand domain but not the real one', () => {
    expect(ids(evaluate({ ...good, website: 'amazon-careers-india.xyz', contactEmail: undefined }))).toEqual(
      expect.arrayContaining(['LOOKALIKE_DOMAIN', 'SUSPICIOUS_TLD'])
    );
    expect(
      ids(evaluate({ ...good, company: 'Amazon', website: 'https://www.amazon.jobs/en', contactEmail: 'x@amazon.com' }))
    ).not.toContain('LOOKALIKE_DOMAIN');
  });
  test('pay bands: very high and high for an internship, none for a senior role', () => {
    expect(ids(evaluate({ ...good, stipend: 150000 }))).toContain('UNREALISTIC_PAY');
    const mid = evaluate({ ...good, stipend: 70000 });
    expect(ids(mid)).toContain('HIGH_PAY_FOR_INTERN');
    expect(ids(mid)).not.toContain('UNREALISTIC_PAY');
    expect(
      ids(
        evaluate({ ...good, role: 'Senior Engineer', text: good.text.replace(/intern/gi, 'engineer'), stipend: 150000 })
      )
    ).not.toContain('UNREALISTIC_PAY');
  });
  test('WhatsApp-only contact, urgency and missing company identity', () => {
    const r = evaluate({ text: 'Urgent hiring, limited seats! WhatsApp only: 9999999999. Earn from home, apply now.' });
    expect(ids(r)).toEqual(
      expect.arrayContaining(['OFF_PLATFORM_CONTACT', 'URGENCY_PRESSURE', 'NO_COMPANY_IDENTITY', 'VAGUE_POSTING'])
    );
  });
  test('a classic scam posting scores high and the score is capped at 100', () => {
    const r = evaluate({
      company: 'Global Tech Hub',
      website: 'global-tech-hub.xyz',
      contactEmail: 'hr.globaltech@gmail.com',
      stipend: 120000,
      role: 'Fresher',
      text: 'Registration fee Rs 999 required. 100% job guaranteed. Pay after selection. Message us on WhatsApp only. Limited seats, apply immediately!',
      reportCount: 5,
    });
    expect(r.level).toBe('high');
    expect(r.score).toBe(100);
  });
  test('community reports add weight, capped at 30', () => {
    const one = evaluate({ ...good, reportCount: 1 });
    expect(one.score).toBe(10);
    expect(evaluate({ ...good, reportCount: 9 }).score).toBe(30);
  });
  test('flags are sorted by weight, heaviest first', () => {
    const r = evaluate({
      ...good,
      text: `${good.text} Registration fee Rs 500. Apply now.`,
      contactEmail: 'a@gmail.com',
    });
    const weights = r.flags.map((f) => f.weight);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });
  test('empty input does not throw', () => {
    expect(() => evaluate({})).not.toThrow();
  });
  test('flags Aadhaar and PAN requests before an offer with weight 18', () => {
    const r = evaluate({
      ...good,
      text: `${good.text} Send your Aadhaar number and PAN card before the interview.`,
    });
    const flag = r.flags.find((f) => f.id === 'PROFILE_ASK');
    expect(flag).toBeDefined();
    expect(flag.weight).toBe(18);
    expect(r.score).toBe(18);
  });
  test('does not flag Aadhaar-linked salary account mentioned after joining', () => {
    const r = evaluate({
      ...good,
      text: `${good.text} An Aadhaar-linked salary account is needed only after joining.`,
    });
    expect(ids(r)).not.toContain('PROFILE_ASK');
    expect(r.score).toBe(0);
  });
  test('handles an 8000-character posting without throwing', () => {
    const longText = `${good.text} ${'a'.repeat(8000 - good.text.length - 1)}`;
    const r = evaluate({ ...good, text: longText });
    expect(r.score).toBe(0);
    expect(r.level).toBe('low');
    expect(r.flags).toEqual([]);
  });
  test('handles non-English unicode text and returns a valid result', () => {
    const r = evaluate({
      ...good,
      text: 'इंटर्नशिप अवसर: आप बैकएंड API बनाएंगे और टीम के साथ काम करेंगे। 🚀',
    });
    expect(r.score).toBe(8);
    expect(r.level).toBe('low');
    expect(ids(r)).toEqual(['VAGUE_POSTING']);
  });
  test('treats stipend of 0 as no stipend and adds no pay flag', () => {
    const r = evaluate({ ...good, stipend: 0 });
    expect(ids(r)).not.toContain('UNREALISTIC_PAY');
    expect(ids(r)).not.toContain('HIGH_PAY_FOR_INTERN');
    expect(r.score).toBe(0);
  });
  test('negative reportCount adds no community flag', () => {
    const r = evaluate({ ...good, reportCount: -3 });
    expect(ids(r)).not.toContain('COMMUNITY_REPORTS');
    expect(r.score).toBe(0);
  });
  test('maximal scam posting caps score at 100 and sorts flags by descending weight', () => {
    const r = evaluate({
      website: 'google-careers-india.xyz',
      contactEmail: 'hr.google@gmail.com',
      stipend: 150000,
      role: 'Intern',
      reportCount: 4,
      text: 'Registration fee Rs 999 required. Send Aadhaar number and PAN card. Pay after selection. 100% placement guaranteed. WhatsApp only: 9999999999. Limited seats, apply immediately!',
    });
    expect(r.score).toBe(100);
    const weights = r.flags.map((f) => f.weight);
    expect(weights.length).toBeGreaterThanOrEqual(8);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });
});

describe('normalizeCompany', () => {
  test('ignores case, punctuation and legal suffixes', () => {
    expect(normalizeCompany('Acme Technologies Pvt. Ltd.')).toBe('acme');
    expect(normalizeCompany('ACME')).toBe('acme');
    expect(normalizeCompany('  ')).toBe('');
  });
});
