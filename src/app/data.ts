import { OLIVIA_IMG, DANIEL_IMG, JAMES_IMG, SARAH_IMG } from './avatars';
// Mock data for the Next Gen Welcome Call prototype.
// Every chart, count and table derives from CALLS so the numbers always agree.

export type Status = 'needs-review' | 'in-progress' | 'incomplete' | 'completed' | 'canceled';

export const STATUS_LABEL: Record<Status, string> = {
  'needs-review': 'Needs review',
  'in-progress': 'In progress',
  'incomplete': 'Incomplete',
  'completed': 'Completed',
  'canceled': 'Canceled',
};

export interface Flag { step: string; kind: 'misunderstood' | 'promise' | 'correction' | 'question' | 'id'; text: string; }

// ID verification runs only on surveys that require it, so many calls have none (idv undefined = N/A).
export interface IdCheck {
  result: 'pass' | 'fail';
  idType: string;          // e.g. "Driver's license (AZ)"
  nameMatch: boolean;
  faceMatch: boolean;
  expired: boolean;
  reason?: string;         // plain-language reason when it failed
}

export interface Call {
  id: number;
  name: string;
  city: string;
  state: string;
  rep: string;
  survey: string;
  trade: 'Solar' | 'Battery' | 'Roofing';
  financing: string;
  status: Status;
  sentDaysAgo: number;
  minutes: number | null;
  stoppedAt: string | null;
  device: 'Phone' | 'Tablet' | 'Desktop';
  flags: Flag[];
  idv?: IdCheck;
  resolved?: boolean;
}

export const REPS = ['Marcus Ellison', 'Dana Whitfield', 'Priya Nair', 'Tom Okafor', 'Ashley Brandt', 'Luis Romero'];
export const STATES = ['CA', 'AZ', 'UT', 'ID', 'TX', 'NV'];
export const STEPS = ['Welcome', 'Your details', 'Your system', 'Your financing', 'HOA', 'Cancellation rights', 'Side promises', 'Savings estimates', 'Wrap up'];

const FIRST = ['Jenny', 'Brian', 'Harold', 'Rachel', 'Katrina', 'Adam', 'Maria', 'Devon', 'Grace', 'Omar', 'Lena', 'Victor', 'Sofia', 'Caleb', 'Nora', 'Isaac', 'Tessa', 'Wes', 'Hana', 'Jordan', 'Ruth', 'Ethan', 'Lucia', 'Paul', 'Erin', 'Mateo', 'Claire', 'Dylan', 'Ivy', 'Reggie'];
const LAST = ['Griffith', 'Monhey', 'Gunderson', 'Zane', 'Bennett', 'Maccios', 'Delgado', 'Price', 'Holloway', 'Haddad', 'Fischer', 'Chu', 'Navarro', 'Pratt', 'Lindqvist', 'Moreau', 'Kaur', 'Tran', 'Okoye', 'Barlow', 'Simms', 'Castillo', 'Yoon', 'Reyes', 'Hart', 'Iverson', 'Doyle', 'Sato', 'Varga', 'Quinn'];
const CITIES: Record<string, string[]> = {
  CA: ['Rocklin', 'Fresno', 'Exeter', 'Riverside'],
  AZ: ['Phoenix', 'Mesa', 'Tucson'],
  UT: ['Lehi', 'St. George', 'Ogden'],
  ID: ['Star', 'Boise', 'Nampa'],
  TX: ['Austin', 'San Antonio'],
  NV: ['Henderson', 'Reno'],
};

// Tiny seeded PRNG so the data is identical on every load.
let seed = 42;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function build(): Call[] {
  const out: Call[] = [];
  for (let i = 0; i < 96; i++) {
    const state = pick(STATES.concat(['CA', 'CA', 'AZ', 'UT']));
    const trade = rnd() < 0.7 ? 'Solar' : rnd() < 0.6 ? 'Battery' : 'Roofing';
    const r = rnd();
    let status: Status = r < 0.62 ? 'completed' : r < 0.74 ? 'needs-review' : r < 0.86 ? 'incomplete' : r < 0.94 ? 'in-progress' : 'canceled';
    const rep = pick(REPS);
    const flags: Flag[] = [];
    if (status === 'needs-review') {
      const k = rnd();
      if (k < 0.4) flags.push({ step: 'Side promises', kind: 'promise', text: 'Says rep promised something not in the contract' });
      else if (k < 0.7) flags.push({ step: 'Your financing', kind: 'misunderstood', text: "Doesn't understand the monthly payment" });
      else flags.push({ step: 'HOA', kind: 'correction', text: 'Corrected HOA contact details' });
      if (rnd() < 0.35) flags.push({ step: 'Your details', kind: 'correction', text: 'Corrected name or email' });
    }
    const dropSteps = ['Your financing', 'Your financing', 'Savings estimates', 'Your system', 'HOA', 'Your financing', 'Cancellation rights'];
    out.push({
      id: 3100 + i,
      name: `${pick(FIRST)} ${pick(LAST)}`,
      city: pick(CITIES[state]),
      state,
      rep,
      survey: trade === 'Solar' ? (rnd() < 0.5 ? 'Solar loan' : 'Solar lease / PPA') : trade === 'Battery' ? 'Battery only' : 'Roofing',
      trade,
      financing: pick(['GoodLeap loan', 'Sungage loan', 'LightReach lease', 'Cash']),
      status,
      sentDaysAgo: Math.floor(rnd() * 360),
      minutes: status === 'completed' || status === 'needs-review' ? Math.round((2.2 + rnd() * 4.5) * 10) / 10 : null,
      stoppedAt: status === 'incomplete' ? pick(dropSteps) : null,
      device: rnd() < 0.68 ? 'Phone' : rnd() < 0.3 ? 'Tablet' : 'Desktop',
      flags,
    });
  }
  // A few hand-written records that mirror what we saw in the current app.
  out.unshift(
    {
      id: 2914, name: 'Jenny Griffith', city: 'Phoenix', state: 'AZ', rep: 'Marcus Ellison', survey: 'Solar loan', trade: 'Solar',
      financing: 'GoodLeap loan', status: 'needs-review', sentDaysAgo: 1, minutes: 4.6, stoppedAt: null, device: 'Phone',
      flags: [
        { step: 'Your details', kind: 'correction', text: 'First name should be Nat, not Jenny' },
        { step: 'Your financing', kind: 'misunderstood', text: "Doesn't understand why the payment can change after redesign" },
        { step: 'Side promises', kind: 'promise', text: 'Rep said the old roof vents would be replaced for free' },
      ],
    },
    {
      id: 11474, name: 'Brian Monhey', city: 'Rocklin', state: 'CA', rep: 'Dana Whitfield', survey: 'Solar loan', trade: 'Solar',
      financing: 'Sungage loan', status: 'needs-review', sentDaysAgo: 2, minutes: 3.9, stoppedAt: null, device: 'Desktop',
      flags: [{ step: 'Side promises', kind: 'promise', text: 'Answered yes to outside promises, then wrote "None"' }],
    },
    {
      id: 766, name: 'Harold Gunderson', city: 'Star', state: 'ID', rep: 'Priya Nair', survey: 'Solar loan', trade: 'Solar',
      financing: 'GoodLeap loan', status: 'incomplete', sentDaysAgo: 4, minutes: null, stoppedAt: 'Your financing', device: 'Phone', flags: [],
    },
    {
      id: 23730, name: 'Adam Maccios', city: 'Exeter', state: 'CA', rep: 'Tom Okafor', survey: 'Solar lease / PPA', trade: 'Solar',
      financing: 'Cash', status: 'needs-review', sentDaysAgo: 3, minutes: 3.0, stoppedAt: null, device: 'Desktop',
      flags: [{ step: 'HOA', kind: 'correction', text: 'HOA details were blank on screen, then corrected' }],
    },
    // Repeat customers: earlier welcome calls for the same homeowner
    {
      id: 2861, name: 'Jenny Griffith', city: 'Phoenix', state: 'AZ', rep: 'Marcus Ellison', survey: 'Solar loan', trade: 'Solar',
      financing: 'GoodLeap loan', status: 'incomplete', sentDaysAgo: 9, minutes: null, stoppedAt: 'Your financing', device: 'Phone', flags: [],
    },
    {
      id: 2795, name: 'Jenny Griffith', city: 'Phoenix', state: 'AZ', rep: 'Marcus Ellison', survey: 'Solar loan', trade: 'Solar',
      financing: 'GoodLeap loan', status: 'canceled', sentDaysAgo: 21, minutes: null, stoppedAt: null, device: 'Phone', flags: [],
    },
    {
      id: 11402, name: 'Brian Monhey', city: 'Rocklin', state: 'CA', rep: 'Dana Whitfield', survey: 'Solar loan', trade: 'Solar',
      financing: 'Sungage loan', status: 'completed', sentDaysAgo: 34, minutes: 4.2, stoppedAt: null, device: 'Desktop', flags: [],
    },
  );
  return out.map(withIdv);
}

const ID_DOCS = ["Driver's license", 'State ID', 'Passport'];
function withIdv(c: Call): Call {
  const fail = (reason: string, x: Partial<IdCheck>): Call => ({
    ...c,
    idv: { result: 'fail', idType: x.idType || `Driver's license (${c.state})`, nameMatch: x.nameMatch ?? true, faceMatch: x.faceMatch ?? true, expired: x.expired ?? false, reason },
    flags: [...c.flags, { step: 'ID verification', kind: 'id', text: reason }],
  });
  const pass = (idType = `Driver's license (${c.state})`): Call => ({ ...c, idv: { result: 'pass', idType, nameMatch: true, faceMatch: true, expired: false } });
  // Hand-picked examples
  if (c.id === 2914) return pass("Driver's license (AZ)");
  if (c.id === 23730) return fail('Name on the ID does not match the contract', { idType: "Driver's license (CA)", nameMatch: false });
  if (c.id === 11474 || c.id === 766 || c.id === 2861 || c.id === 2795) return c;   // survey had no ID check
  if (c.status !== 'completed' && c.status !== 'needs-review') return c;
  const h = (c.id * 2654435761) % 100;
  if (h < 45) return c;                                  // N/A: this survey doesn't verify ID
  const doc = ID_DOCS[h % 3] + (h % 3 === 2 ? '' : ` (${c.state})`);
  if (c.status === 'needs-review' && h > 80) {
    return h % 2 ? fail('Selfie did not match the photo on the ID', { idType: doc, faceMatch: false })
                 : fail('ID is expired', { idType: doc, expired: true });
  }
  return pass(doc);
}

export const CALLS: Call[] = build();

// ---------- The detailed record used on the call review screen ----------

export interface Answer {
  step: string;
  question: string;
  shown?: { label: string; value: string }[];
  answer: string;
  tone: 'ok' | 'flag' | 'info';
  correction?: { field: string; from: string; to: string }[];
  note?: string;
  at: string; // timestamp in recording
}

export const JENNY_ANSWERS: Answer[] = [
  { step: 'Welcome', question: 'Ready to review your solar project?', answer: 'Started', tone: 'info', at: '0:00' },
  {
    step: 'Your details', question: 'Is this your name, email and phone?',
    shown: [{ label: 'Name', value: 'Jenny Griffith' }, { label: 'Email', value: 'jgriffith@example.com' }, { label: 'Phone', value: '(916) 555-1234' }],
    answer: 'Something is wrong', tone: 'flag', correction: [{ field: 'First name', from: 'Jenny', to: 'Nat' }], at: '0:24',
  },
  {
    step: 'Your system', question: 'Is this where we are installing, and is the system right?',
    shown: [{ label: 'Address', value: '2501 W Phelps Rd, Phoenix, AZ 85023' }, { label: 'System', value: '8.4 kW, 21 panels' }, { label: 'Yearly production', value: 'About 12,400 kWh' }],
    answer: 'Looks right', tone: 'ok', at: '0:52',
  },
  {
    step: 'Your financing', question: 'Your loan: is this what you agreed to?',
    shown: [{ label: 'Lender', value: 'GoodLeap' }, { label: 'Term', value: '25 years' }, { label: 'Rate', value: '3.99% APR' }, { label: 'Payment', value: '$142.18 / mo' }],
    answer: 'Looks right', tone: 'ok', at: '1:20',
  },
  {
    step: 'Your financing', question: 'Your payment can change if the design changes after the site survey. Does that make sense?',
    answer: "I don't understand", tone: 'flag', note: 'Asked Olivia: "Why would my payment go up?" Olivia explained redesigns and offered a callback. Callback requested.', at: '1:58',
  },
  { step: 'HOA', question: 'Is there an HOA where you live?', answer: 'No', tone: 'ok', at: '2:41' },
  { step: 'Cancellation rights', question: 'Did your rep walk you through your 3-day right to cancel?', answer: 'Yes', tone: 'ok', at: '2:52' },
  {
    step: 'Side promises', question: 'Did your rep promise anything that isn\'t written in your contract?',
    answer: 'Yes', tone: 'flag', note: 'Homeowner wrote: "He said they\'d replace the old roof vents for free."', at: '3:18',
  },
  { step: 'Savings estimates', question: 'Savings are estimates. You may still get a small utility bill. Okay?', answer: 'Understood', tone: 'ok', at: '3:55' },
  { step: 'Wrap up', question: 'All set. Here is what happens next.', answer: 'Finished', tone: 'info', at: '4:34' },
];

export const JENNY_TRANSCRIPT: { at: string; who: 'Olivia' | 'Jenny'; text: string; flag?: boolean }[] = [
  { at: '0:02', who: 'Olivia', text: "Hi Jenny, I'm Olivia. This takes about five minutes, and you can ask me anything along the way." },
  { at: '0:14', who: 'Jenny', text: 'Okay, sounds good.' },
  { at: '0:24', who: 'Olivia', text: 'First, is this your name, email and phone number?' },
  { at: '0:31', who: 'Jenny', text: 'Actually I go by Nat. Can you fix that?', flag: true },
  { at: '0:52', who: 'Olivia', text: "Got it. Next, here's your install address and your 8.4 kilowatt system." },
  { at: '1:04', who: 'Jenny', text: 'Yep, that looks right.' },
  { at: '1:20', who: 'Olivia', text: 'Your GoodLeap loan is 25 years at 3.99 percent, about 142 dollars a month.' },
  { at: '1:58', who: 'Olivia', text: 'If the design changes after the site survey, your payment can change too.' },
  { at: '2:06', who: 'Jenny', text: "Wait, why would my payment go up? Nobody told me that.", flag: true },
  { at: '2:12', who: 'Olivia', text: 'Sometimes the site survey finds shading or roof space that changes the panel count. Your contractor will confirm any change before install. Want someone to call you about it?' },
  { at: '2:30', who: 'Jenny', text: 'Yes, please have someone call me.' },
  { at: '3:18', who: 'Olivia', text: "Did your rep promise anything that isn't in your contract?" },
  { at: '3:24', who: 'Jenny', text: "He said they'd replace the old roof vents for free.", flag: true },
  { at: '3:40', who: 'Olivia', text: "Thanks for telling me. I've noted it so your contractor can confirm it in writing." },
  { at: '4:34', who: 'Olivia', text: "That's everything. Your site survey is next, and you'll get a text to schedule it." },
];

// ---------- Homeowner deal used in the call experience ----------

export const DEAL = {
  homeowner: 'Jenny Griffith',
  firstName: 'Jenny',
  email: 'jgriffith@example.com',
  phone: '(916) 555-1234',
  address: '2501 W Phelps Rd, Phoenix, AZ 85023',
  contractor: 'Sunline Energy',
  rep: 'Marcus Ellison',
  system: '8.4 kW solar, 21 panels',
  production: 'About 12,400 kWh a year',
  lender: 'GoodLeap',
  term: '25 years',
  rate: '3.99% APR',
  payment: '$142.18 a month',
  firstPayment: 'At least 30 days after your system is turned on',
  cancelBy: 'Midnight, December 1, 2026',
  hoa: 'None on file',
};

// What the live AI is allowed to answer from. Anything else is handed to a person.
export const DEAL_DOCS = `
APPROVED PROJECT FACTS (the only source you may answer from):
- Homeowner: Jenny Griffith, 2501 W Phelps Rd, Phoenix, AZ 85023
- Contractor: Sunline Energy. Sales rep: Marcus Ellison. Support line: (602) 555-0140.
- System: 8.4 kW solar, 21 panels, estimated production about 12,400 kWh per year.
- Financing: GoodLeap loan, 25 year term, 3.99% APR, estimated payment $142.18 per month.
- The payment is based on the current design. After the site survey, the design may change (for example due to shading or roof space). If the panel count changes, the loan amount and monthly payment can change. The contractor must confirm any change with the homeowner before install.
- First payment: due at least 30 days after the system is turned on (permission to operate).
- Right to cancel: the homeowner may cancel within 3 business days of signing, by midnight December 1, 2026, by emailing or mailing the signed cancellation notice to Sunline Energy.
- Savings are estimates based on the homeowner's past usage. The homeowner may still receive a utility bill, especially if usage goes up.
- The rep is not a tax advisor. Questions about the federal solar tax credit should go to a tax professional.
- Anything not written in the contract (for example free roof work or gift cards) is not part of the agreement unless the contractor adds it in writing.
- Next steps: site survey (scheduled by text within 3 days), final design, permit, install (usually 1 day), inspection, utility approval, system on.
`;

// ---------- Survey builder (existing survey editor) ----------

export interface SurveyStep { id: string; title: string; kind: 'review' | 'disclosure' | 'question' | 'intro' | 'wrap'; say: string; shows?: string[]; showIf?: string; flagOn?: string; }

export const SOLAR_LOAN_STEPS: SurveyStep[] = [
  { id: 's1', title: 'Welcome', kind: 'intro', say: "Hi {first_name}, I'm Amy. This takes about 5 minutes. You can tap your answers or say them out loud, and ask me anything along the way." },
  { id: 's2', title: 'Your details', kind: 'review', say: 'First, is this your name, email and phone number?', shows: ['Name', 'Email', 'Phone'], flagOn: 'Something is wrong' },
  { id: 's3', title: 'Your system', kind: 'review', say: "Here's your install address and your {system_size} system. Does this look right?", shows: ['Address', 'System', 'Yearly production'], flagOn: 'Something is wrong' },
  { id: 's4', title: 'Your financing', kind: 'review', say: 'Your {lender} loan is {term} at {rate}, about {payment}. Is that what you agreed to?', shows: ['Lender', 'Term', 'Rate', 'Payment'], flagOn: 'Something is wrong' },
  { id: 's5', title: 'Payment can change', kind: 'disclosure', say: 'If the design changes after the site survey, your payment can change too. Your contractor will confirm any change first.', flagOn: "I don't understand" },
  { id: 's6', title: 'HOA', kind: 'question', say: 'Is there a homeowners association where you live?', showIf: 'HOA on file' },
  { id: 's7', title: 'Cancellation rights', kind: 'disclosure', say: 'You can cancel within 3 business days, by {cancel_by}. Did your rep walk you through that?', flagOn: 'No' },
  { id: 's8', title: 'Side promises', kind: 'question', say: "Did your rep promise anything that isn't written in your contract?", flagOn: 'Yes' },
  { id: 's8b', title: 'Savings estimates', kind: 'disclosure', flagOn: "I don't understand", say: 'Do you understand that any projections regarding savings and future electricity prices are estimates based on your current electrical usage (that you provided to your representative) and that you may still have utility charges and may still have to purchase additional electricity from the utility if you consume more than your system is able to offset?' },
  { id: 's9', title: 'Wrap up', kind: 'wrap', say: "That's everything. Here's what happens next." },
];

// ---------- Org data pulled from the org's SubHub database (mock) ----------

export interface FilterField { key: string; label: string; values?: string[]; freeText?: boolean; custom?: boolean; }
export interface DealField { key: string; label: string; sample: string; }

export const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'];

export const ORG = {
  name: 'Sunline Energy',
  // Filters: decide which homeowners see a question.
  filterFields: [
    { key: 'jobType', label: 'Job type', values: ['Solar', 'Battery', 'Solar + Battery', 'HVAC', 'Roofing', 'Generator'] },
    { key: 'dealType', label: 'Deal type', values: ['Loan', 'Cash', 'Lease/PPA'] },
    { key: 'state', label: 'State', values: US_STATES },
    { key: 'financePartner', label: 'Finance partner', values: ['GoodLeap', 'Sungage', 'LightReach', 'Arcadia', 'Mosaic'] },
    { key: 'lender', label: 'Lender', values: ['Cross River Bank', 'WebBank', 'Technology Credit Union', 'Sungage Financial', 'LightReach Capital'] },
    { key: 'installer', label: 'Installer name', values: ['Sunline Install Team', 'Peak Roofing Co.', 'Desert Air HVAC'], custom: true },
    { key: 'utility', label: 'Utility', values: ['APS', 'SRP', 'PG&E', 'SCE', 'Rocky Mountain Power', 'Idaho Power'], custom: true },
    { key: 'salesRep', label: 'Sales rep', values: ['Marcus Ellison', 'Dana Whitfield', 'Priya Nair', 'Tom Okafor', 'Ashley Brandt', 'Luis Romero'], custom: true },
    { key: 'zip', label: 'Address ZIP code', freeText: true, custom: true },
    { key: 'hoa', label: 'HOA on file', values: ['Yes', 'No'], custom: true },
  ] as FilterField[],
  // Tags: deal details shown on a question for the homeowner to confirm.
  dealFields: [
    { key: 'name', label: 'Homeowner name', sample: 'Jenny Griffith' },
    { key: 'email', label: 'Email', sample: 'jgriffith@example.com' },
    { key: 'phone', label: 'Phone', sample: '(916) 555-1234' },
    { key: 'address', label: 'Install address', sample: '2501 W Phelps Rd, Phoenix, AZ' },
    { key: 'jobType', label: 'Job type', sample: 'Solar' },
    { key: 'systemSize', label: 'System size', sample: '8.4 kW, 21 panels' },
    { key: 'production', label: 'Yearly production', sample: 'About 12,400 kWh' },
    { key: 'financePartner', label: 'Finance partner', sample: 'GoodLeap' },
    { key: 'lender', label: 'Lender', sample: 'Cross River Bank' },
    { key: 'term', label: 'Loan term', sample: '25 years' },
    { key: 'rate', label: 'Rate', sample: '3.99% APR' },
    { key: 'payment', label: 'Monthly payment', sample: '$142.18' },
    { key: 'firstPayment', label: 'First payment due', sample: '30+ days after system on' },
    { key: 'totalPrice', label: 'Total price', sample: '$28,450' },
    { key: 'escalator', label: 'Lease escalator', sample: '2.9% per year' },
    { key: 'hoaName', label: 'HOA name', sample: 'Desert Ridge HOA' },
    { key: 'utility', label: 'Utility', sample: 'APS' },
    { key: 'installer', label: 'Installer', sample: 'Sunline Install Team' },
    { key: 'salesRep', label: 'Sales rep', sample: 'Marcus Ellison' },
    { key: 'cancelBy', label: 'Cancel-by date', sample: 'Midnight, Dec 1, 2026' },
    { key: 'installDate', label: 'Install date', sample: 'Jan 14, 2027' },
  ] as DealField[],
  presenters: [
    // LiveAvatar (HeyGen) preset avatars. img = headshot from app.liveavatar.com; clip = optional short talking mp4 exported from LiveAvatar.
    { id: 'olivia', name: 'Olivia', note: 'LiveAvatar preset', tts: 'airy', voice: 'Warm and calm', img: OLIVIA_IMG, clip: '' },
    { id: 'daniel', name: 'Daniel', note: 'LiveAvatar preset', tts: 'rounded', voice: 'Friendly and upbeat', img: DANIEL_IMG, clip: '' },
    { id: 'james', name: 'James', note: 'LiveAvatar preset', tts: 'buttery', voice: 'Deep and steady', img: JAMES_IMG, clip: '' },
    { id: 'sarah', name: 'Sarah', note: 'LiveAvatar preset', tts: 'glassy', voice: 'Clear and even', img: SARAH_IMG, clip: '' },
  ],
  mergeFields: ['first_name', 'last_name', 'rep_name', 'contractor_name', 'job_type', 'install_address', 'survey_link', 'link_expires'],
};

export const SEND_WHEN = ['When the contract is signed', 'When financing is approved', 'When install is complete', 'When system is turned on (PTO)', 'When a change order is signed', 'Manually'];

export type SurveyType = 'pre-install' | 'post-install';
export const SURVEY_TYPE_LABEL: Record<SurveyType, string> = { 'pre-install': 'Pre-install', 'post-install': 'Post-install' };
export type AnswerType = 'confirm' | 'yes-no' | 'choice' | 'text' | 'rating';
export const ANSWER_LABEL: Record<AnswerType, string> = { confirm: 'Confirm details', 'yes-no': 'Yes / No', choice: 'Pick one', text: 'Free text', rating: '1 to 5 rating' };

export interface Filter { field: string; values: string[]; }
export interface DraftQuestion {
  id: string; text: string; answer: AnswerType; flagOn?: string;
  tags: string[];      // deal fields the homeowner confirms on this question
  filters: Filter[];   // who sees it; empty = all customers
  source: 'agent' | 'user';
  verbatim?: boolean;   // presenter says "I'm going to read this verbatim," then reads the text word for word
  choices?: string[];   // answer options for "Pick one" questions
  optional?: boolean;   // homeowner can skip it
}
export interface SurveyDraft {
  id: string;
  type: SurveyType | null;
  changeOrder: boolean | null;
  name: string;
  presenter: string | null;
  email: { subject: string; body: string; sendWhen: string };
  questions: DraftQuestion[];
  status?: SurveyStatus;   // draft, enabled or disabled
  createdAt?: string;      // ISO date
  updatedAt?: string;      // ISO date
  createdBy?: string;      // user's full name
  updatedBy?: string;
}
/** The signed-in user in this prototype. */
export const CURRENT_USER = 'Logan Merkley';
export type SurveyStatus = 'draft' | 'enabled' | 'disabled';
export const SURVEY_STATUS_LABEL: Record<SurveyStatus, string> = { draft: 'Draft', enabled: 'Enabled', disabled: 'Disabled' };

export const EXAMPLE_SURVEY_ID = 'e0e4dd68-2c28-4e99-bc37-a79568ed9f57';
/** Survey IDs are UUIDs, like the platform's. */
export function newSurveyId(): string {
  try { if (crypto?.randomUUID) return crypto.randomUUID(); } catch {}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
}
export const EMPTY_DRAFT = (): SurveyDraft => ({
  id: newSurveyId(), type: null, changeOrder: null, name: '', presenter: null,
  email: { subject: '', body: '', sendWhen: '' }, questions: [], status: 'draft',
});

let qn = 0;
const q = (text: string, answer: AnswerType, tags: string[], filters: Filter[] = [], flagOn?: string): DraftQuestion =>
  ({ id: 'q' + (++qn).toString(36) + Math.random().toString(36).slice(2, 5), text, answer, tags, filters, flagOn, source: 'agent' });

const SOLARISH: Filter = { field: 'jobType', values: ['Solar', 'Solar + Battery'] };

// Starter questions the assistant suggests, one card at a time.
/** Opening consent question: always the first suggested question. */
/** Previous consent text, kept so saved surveys can be upgraded to the new template. */
export const OLD_INTRO_TEXT = 'Congratulations on making the switch to solar and joining the Seamless family! We are committed to delivering a 5-star experience to you. We need to confirm some details through this automated survey. The survey will be both audio and video recorded for quality and training purposes. Just verbally state your response and click the appropriate button for your answer choice. If you need to ask your representative a question, please stop the call and re-start it once you are sure of your answer. The responses provided do not alter the terms of your signed agreement. Are you okay with us moving forward?';
export const INTRO_TEXT = "This call with {presenter}, an AI assistant, is recorded on video and transcribed, and others in the room may be heard. We use your camera to confirm you're the one on the call. Is it okay if we continue?";

/** {token} in a question's text → the deal field it fills in from. {presenter} is the survey's AI presenter. */
export const MERGE_TOKENS: Record<string, string> = {
  name: 'name', sales_rep: 'salesRep', system_size: 'systemSize', install_date: 'installDate',
  price: 'totalPrice', lender: 'lender', monthly_payment: 'payment', email: 'email', phone: 'phone', utility: 'utility',
};

/** The main template: the standard pre-install welcome call. */
export function mainTemplate(): DraftQuestion[] {
  const vb = (x: DraftQuestion): DraftQuestion => ({ ...x, verbatim: true });
  return [
    q(INTRO_TEXT, 'yes-no', [], [], 'No'),
    q('I have your name as {name}. Is that spelling right?', 'confirm', ['name'], [], 'Something is wrong'),
    q('Does the name on the utility account match {name}?', 'confirm', ['name', 'utility'], [], 'Something is wrong'),
    q('Are the email and phone number on the agreement still right?', 'confirm', ['email', 'phone'], [], 'Something is wrong'),
    q("{sales_rep} is your sales rep, and they don't represent the utility or a government agency. Does that match what you understood?", 'yes-no', ['salesRep'], [], 'No'),
    q('Your agreement includes an equipment warranty and a workmanship warranty. Do you understand that?', 'yes-no', [], [], 'No'),
    q('Your system is {system_size}. The design can still change after the site survey. Does that match your agreement?', 'yes-no', ['systemSize'], [], 'No'),
    vb(q('You may cancel this agreement by written notice within the cancellation window in your signed agreement. Your sales representative, {sales_rep}, should already have reviewed that period with you. Spartan Solar reserves the right to cancel the agreement if the site survey, utility approval, or financing review shows the project cannot be completed as proposed. That kind of cancellation does not create a penalty for you.', 'yes-no', ['salesRep', 'cancelBy'], [], 'No')),
    q("Your install date is {install_date}. That's an estimate, not a promised turn-on date, and payments start after the system is on. Does that sound right?", 'yes-no', ['installDate'], [], 'No'),
    q('Did you sign the home improvement contract and the lease or power purchase agreement?', 'yes-no', [], [], 'No'),
    q('Did you get a copy of the signed agreement by email?', 'yes-no', ['email'], [], 'No'),
    vb(q('Your agreement price is {price}. Your payments run through {lender}. Your estimated monthly payment is {monthly_payment}. These are the figures in your signed agreement.', 'yes-no', ['totalPrice', 'lender', 'payment'], [], 'No')),
    { ...q('Is there an active homeowners association in your neighborhood?', 'choice', [], []), choices: ['Yes, there is an active association', 'No active association'] },
    q("Did {sales_rep} offer anything that isn't in the written agreement?", 'yes-no', ['salesRep'], [], 'Yes'),
    { ...q('Our customer excellence team will follow up with the next steps. Are you good to wrap up?', 'yes-no', [], []), optional: true },
  ];
}
export const introQuestion = (): DraftQuestion => q(INTRO_TEXT, 'yes-no', [], [], 'No');
export function withIntro(qs: DraftQuestion[]): DraftQuestion[] {
  return qs.some(x => x.text === INTRO_TEXT) ? qs : [introQuestion(), ...qs];
}
export function suggestedQuestions(type: SurveyType | null, changeOrder: boolean | null): DraftQuestion[] {
  return withIntro(baseSuggestions(type, changeOrder));
}
function baseSuggestions(type: SurveyType | null, changeOrder: boolean | null): DraftQuestion[] {
  if (changeOrder) {
    const base = [
      q("Here's what changed in your project. Does this match what you agreed to?", 'confirm', ['systemSize', 'production'], [], 'Something is wrong'),
      q('Here is your new loan payment. Is that what you expected?', 'confirm', ['financePartner', 'payment'], [{ field: 'dealType', values: ['Loan'] }], 'Something is wrong'),
      q('Here is your new total price. Is that what you expected?', 'confirm', ['totalPrice'], [{ field: 'dealType', values: ['Cash'] }], 'Something is wrong'),
      q('Did someone explain why the change was needed?', 'yes-no', [], [], 'No'),
    ];
    return type === 'post-install'
      ? [...base, q('Is your system still turned on and working?', 'yes-no', [], [], 'No')]
      : [...base, q('Did your rep promise anything that is not written in your change order?', 'yes-no', [], [], 'Yes')];
  }
  if (type === 'post-install') return [
    q('Is your system turned on and working?', 'yes-no', ['systemSize'], [], 'No'),
    q('Did the crew clean up and leave your property the way they found it?', 'yes-no', ['installer'], [], 'No'),
    q('Is your monitoring app set up and showing production?', 'yes-no', ['production'], [{ field: 'jobType', values: ['Solar', 'Solar + Battery', 'Battery'] }], 'No'),
    q('Here is when your first loan payment is due. Did anyone explain it?', 'yes-no', ['firstPayment', 'payment'], [{ field: 'dealType', values: ['Loan'] }], 'No'),
    q('How would you rate your install experience?', 'rating', [], []),
    q('Anything we should fix or follow up on?', 'text', [], []),
  ];
  return mainTemplate().slice(1);   // withIntro() puts the consent question back on top
  return [
    q('Is this your name, email and phone number?', 'confirm', ['name', 'email', 'phone'], [], 'Something is wrong'),
    q('Is this where we are installing, and is the system right?', 'confirm', ['address', 'systemSize', 'production'], [], 'Something is wrong'),
    q('Here are your loan terms. Is this what you agreed to?', 'confirm', ['financePartner', 'term', 'rate', 'payment'], [{ field: 'dealType', values: ['Loan'] }], 'Something is wrong'),
    q('Your payment can change if the design changes after the site survey. Does that make sense?', 'yes-no', ['payment'], [{ field: 'dealType', values: ['Loan'] }, SOLARISH], "I don't understand"),
    q('Your lease payment goes up a set amount each year. Did your rep explain the escalator?', 'yes-no', ['payment', 'escalator'], [{ field: 'dealType', values: ['Lease/PPA'] }], 'No'),
    q('Is this the total price you agreed to pay?', 'confirm', ['totalPrice'], [{ field: 'dealType', values: ['Cash'] }], 'Something is wrong'),
    q('Your HOA may need to approve the project first. Is this your HOA?', 'confirm', ['hoaName'], [{ field: 'hoa', values: ['Yes'] }], 'Something is wrong'),
    q('Did your rep explain your right to cancel within 3 business days?', 'yes-no', ['cancelBy'], [], 'No'),
    q('Did your rep promise anything that is not written in your contract?', 'yes-no', [], [], 'Yes'),
    q('Savings are estimates. You may still get a small utility bill. Okay?', 'yes-no', ['production'], [SOLARISH], "I don't understand"),
  ];
}

export function draftEmail(type: SurveyType | null, changeOrder: boolean | null) {
  if (changeOrder) return {
    sendWhen: 'When a change order is signed',
    subject: '{first_name}, please review the change to your project',
    body: "Hi {first_name},\n\nYour project with {contractor_name} has changed. Before we move ahead, please take 3 minutes to review what changed and confirm it looks right.\n\nStart here: {survey_link}\nThis link expires {link_expires}.\n\nQuestions? Reply to this email or call {rep_name}.",
  };
  if (type === 'post-install') return {
    sendWhen: 'When install is complete',
    subject: '{first_name}, how did your install go?',
    body: "Hi {first_name},\n\nYour install is complete. We'd love 3 minutes of your time to make sure everything went the way it should.\n\nStart here: {survey_link}\nThis link expires {link_expires}.\n\nThanks,\n{contractor_name}",
  };
  return {
    sendWhen: 'When the contract is signed',
    subject: '{first_name}, a quick 5-minute review of your project',
    body: "Hi {first_name},\n\nThanks for choosing {contractor_name}. Before we schedule your install, we'd like to walk through your project details together. It takes about 5 minutes, and you can ask questions along the way.\n\nStart here: {survey_link}\nThis link expires {link_expires}.\n\nQuestions? Reply to this email or call {rep_name}.",
  };
}

// The example survey shown on the Surveys tab.
export function exampleSurvey(): SurveyDraft {
  const qs = suggestedQuestions('pre-install', false);
  // Two org-specific extras that show off filters: after Q11 (agreement copy) and Q12 (price and payment)
  qs.splice(11, 0, q('Did your rep give you the California Solar Consumer Protection Guide?', 'yes-no', [], [{ field: 'state', values: ['CA'] }], 'No'));
  qs.splice(13, 0, q('GoodLeap will email you to confirm your loan documents. Have you received that email?', 'yes-no', ['financePartner', 'email'], [{ field: 'financePartner', values: ['GoodLeap'] }], 'No'));
  return {
    id: EXAMPLE_SURVEY_ID, type: 'pre-install', changeOrder: false, name: 'Solar pre-install welcome call', presenter: 'olivia',
    email: {
      sendWhen: 'When the contract is signed',
      subject: '{first_name}, a quick 5-minute review of your solar project',
      body: "Hi {first_name},\n\nThanks for choosing {contractor_name}. Before we schedule your install, we'd like to walk through your project details together. It takes about 5 minutes, you can answer by tapping or speaking, and you can ask questions along the way.\n\nStart here: {survey_link}\nThis link expires {link_expires}.\n\nQuestions? Reply to this email or call {rep_name}.",
    },
    questions: qs,
    status: 'enabled', createdAt: '2026-11-12T16:20:00Z', updatedAt: '2026-11-24T21:05:00Z', createdBy: 'Logan Merkley', updatedBy: 'Logan Merkley',
  };
}

// Sample deals used to test which questions a homeowner would see
export const SAMPLE_DEALS = [
  { label: 'Solar loan · GoodLeap · AZ', vals: { jobType: 'Solar', dealType: 'Loan', state: 'AZ', financePartner: 'GoodLeap', lender: 'Cross River Bank', installer: 'Sunline Install Team', utility: 'APS', salesRep: 'Marcus Ellison', zip: '85023', hoa: 'No' } as Record<string, string> },
  { label: 'Solar lease · LightReach · CA', vals: { jobType: 'Solar', dealType: 'Lease/PPA', state: 'CA', financePartner: 'LightReach', lender: 'LightReach Capital', installer: 'Sunline Install Team', utility: 'PG&E', salesRep: 'Dana Whitfield', zip: '95677', hoa: 'Yes' } as Record<string, string> },
  { label: 'Roofing cash · UT', vals: { jobType: 'Roofing', dealType: 'Cash', state: 'UT', financePartner: '', lender: '', installer: 'Peak Roofing Co.', utility: 'Rocky Mountain Power', salesRep: 'Tom Okafor', zip: '84043', hoa: 'No' } as Record<string, string> },
  { label: 'HVAC loan · Mosaic · ID', vals: { jobType: 'HVAC', dealType: 'Loan', state: 'ID', financePartner: 'Mosaic', lender: 'WebBank', installer: 'Desert Air HVAC', utility: 'Idaho Power', salesRep: 'Priya Nair', zip: '83669', hoa: 'No' } as Record<string, string> },
];

export const DROP_OFF = [
  { step: 'Welcome', left: 3 },
  { step: 'Your details', left: 2 },
  { step: 'Your system', left: 3 },
  { step: 'Your financing', left: 9 },
  { step: 'Payment can change', left: 4 },
  { step: 'HOA', left: 2 },
  { step: 'Cancellation rights', left: 2 },
  { step: 'Savings estimates', left: 3 },
];

// ---------- Org-wide history for the dashboard's bottom charts (sample data) ----------
export const SURVEYS_BY_STATE: { abbr: string; name: string; n: number }[] = [
  { abbr: 'CA', name: 'California', n: 3518 }, { abbr: 'TX', name: 'Texas', n: 2306 }, { abbr: 'AZ', name: 'Arizona', n: 2041 },
  { abbr: 'UT', name: 'Utah', n: 1477 }, { abbr: 'FL', name: 'Florida', n: 982 }, { abbr: 'NV', name: 'Nevada', n: 618 },
  { abbr: 'ID', name: 'Idaho', n: 544 }, { abbr: 'CO', name: 'Colorado', n: 409 }, { abbr: 'PA', name: 'Pennsylvania', n: 301 },
  { abbr: 'NJ', name: 'New Jersey', n: 262 }, { abbr: 'MD', name: 'Maryland', n: 238 }, { abbr: 'VA', name: 'Virginia', n: 177 },
  { abbr: 'NC', name: 'North Carolina', n: 149 }, { abbr: 'IL', name: 'Illinois', n: 118 }, { abbr: 'MA', name: 'Massachusetts', n: 91 },
  { abbr: 'NY', name: 'New York', n: 74 }, { abbr: 'NM', name: 'New Mexico', n: 58 }, { abbr: 'WA', name: 'Washington', n: 41 },
  { abbr: 'OR', name: 'Oregon', n: 26 }, { abbr: 'GA', name: 'Georgia', n: 17 }, { abbr: 'LA', name: 'Louisiana', n: 11 }, { abbr: 'TN', name: 'Tennessee', n: 6 },
];
/** New customers per month. null = month not reached yet. */
export const CUSTOMER_ACTIVITY: Record<string, (number | null)[]> = {
  '2026': [412, 598, 1043, 961, 1012, 1127, 1088, 934, 862, 991, 704, null],
  '2025': [288, 402, 744, 803, 861, 930, 905, 842, 777, 816, 590, 344],
  '2024': [196, 251, 488, 552, 610, 668, 640, 597, 541, 563, 402, 237],
};

// ---------- Custom filters: any field on the SubHub project record ----------
export type CustomKind = 'date' | 'number' | 'text' | 'select';
export interface CustomField { key: string; label: string; group: string; kind: CustomKind; unit?: string; prefix?: string; values?: string[]; }
export const CUSTOM_FIELDS: CustomField[] = [
  { key: 'createdAt', label: 'Created date', group: 'Dates', kind: 'date' },
  { key: 'signedAt', label: 'Contract signed date', group: 'Dates', kind: 'date' },
  { key: 'installAt', label: 'Install date', group: 'Dates', kind: 'date' },
  { key: 'ptoAt', label: 'PTO date', group: 'Dates', kind: 'date' },
  { key: 'address', label: 'Street address', group: 'Location', kind: 'text' },
  { key: 'city', label: 'City', group: 'Location', kind: 'text' },
  { key: 'county', label: 'County', group: 'Location', kind: 'text' },
  { key: 'country', label: 'Country', group: 'Location', kind: 'select', values: ['United States', 'Canada', 'Puerto Rico', 'Mexico'] },
  { key: 'systemKw', label: 'System size', group: 'Project', kind: 'number', unit: 'kW' },
  { key: 'panels', label: 'Panel count', group: 'Project', kind: 'number' },
  { key: 'stage', label: 'Project stage', group: 'Project', kind: 'select', values: ['Sold', 'Site survey', 'Design', 'Permitting', 'Install', 'Inspection', 'PTO'] },
  { key: 'roofType', label: 'Roof type', group: 'Project', kind: 'select', values: ['Comp shingle', 'Tile', 'Metal', 'Flat', 'Ground mount'] },
  { key: 'contractAmt', label: 'Contract amount', group: 'Money', kind: 'number', prefix: '$' },
  { key: 'loanAmt', label: 'Loan amount', group: 'Money', kind: 'number', prefix: '$' },
  { key: 'payment', label: 'Monthly payment', group: 'Money', kind: 'number', prefix: '$' },
  { key: 'leadSource', label: 'Lead source', group: 'Sales', kind: 'select', values: ['Door to door', 'Referral', 'Website', 'Event', 'Partner', 'Call center'] },
  { key: 'salesOffice', label: 'Sales office', group: 'Sales', kind: 'text' },
];
export const CUSTOM_PREFIX = 'custom:';
export const customField = (k: string) => k.startsWith(CUSTOM_PREFIX) ? CUSTOM_FIELDS.find(f => CUSTOM_PREFIX + f.key === k) : undefined;
