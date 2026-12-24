// Made-up job seekers, so people can try the app before entering their own details. SAMPLES lists
// them, engineer first. The tests run every check over every entry, so a sample can't be added
// without passing them.
//
// Each sample's settings are written to match its resume text, so each check passes on purpose,
// and each text avoids em and en dashes and the words to avoid that the sample sets for itself
// (the default list is empty):
// - Engineer (Jordan Rivera): "10+ years in distributed systems" matches the experience claim,
//   "5 direct reports" matches the team size, and "Meridian Cloud" is the required phrase.
// - Product manager (Morgan Ellis): "9+ years in product" matches the experience claim,
//   "4 direct reports" matches the team size, and "Brightline Payments" is the required phrase.
// - Customer success (Riley Novak): "8+ years in customer success" matches the experience claim,
//   "3 direct reports" matches the team size, and "Fernbrook Software" is the required phrase.
// All three also have a second version with several kinds of change for Compare, a pay below the pay
// floor, a role that requires relocation and an overdue next step, to show those flags.
import { emptyLibrary, type Library } from "./types";

export interface Sample {
  id: "engineer" | "product" | "success";
  label: string;
  role: string;
  build: (now?: Date) => Library;
}

const v1 = `# Jordan Rivera
jordan.rivera@example.com | 555.010.0199 | Springfield

## Summary
Software engineer with **10+ years in distributed systems**, focused on reliable, observable backend services and developer tooling.

## Skills
**Languages:** Go, Python, TypeScript, SQL
**Backend:** gRPC, REST, Kafka, PostgreSQL, Redis
**Infrastructure:** AWS, Kubernetes, Terraform, Docker
**Practices:** CI/CD, observability (Prometheus, OpenTelemetry), on-call and incident response, design and code review

## Experience
### Meridian Cloud\t2021 - Present
Senior Software Engineer, Platform\t2023 - Present
* Redesigned the event-processing pipeline (Go, Kafka), cutting p99 latency from 2.4s to **380ms** at **45,000** events per second
* Led the move of 40 services from virtual machines to Kubernetes, reducing infrastructure cost by **28%** and deploy time from 45 minutes to 6
* Introduced service-level objectives and error-budget alerts, raising availability of the payments API from 99.9% to **99.99%**
* Tech lead for the platform team, with 5 direct reports; ran hiring, onboarding and quarterly planning
Software Engineer II\t2021 - 2023
* Built the internal deploy tool that cut release prep from a day to **2 hours** for 12 teams

### Lattice Data
Software Engineer\t2018 - 2021
* Built a multi-tenant ingestion service (Python, PostgreSQL) that processes **1.2 billion** rows per day
* Cut the nightly batch job from 9 hours to **90 minutes** by partitioning the data and running the steps in parallel
* Wrote on-call runbooks that lowered median incident resolution time from 70 to 25 minutes
* Mentored 3 junior engineers, two of whom were promoted within 18 months

### Pinecrest Systems
Software Engineer\t2015 - 2018
* Developed REST APIs (Python, Django) used by **200** enterprise customers
* Raised automated test coverage from 35% to **80%** and moved releases from monthly to weekly

## Open source and talks
* Maintain a distributed rate-limiting library in Go, used by **60** public repositories
* Gave a talk on diagnosing Kafka consumer lag at a regional engineering meetup

## Education
State University\tB.S. Computer Science

## Certifications
AWS Certified Solutions Architect, Associate\t2022`;

const v2 = v1
  .replace(
    "focused on reliable, observable backend services and developer tooling.",
    "focused on reliability and observability for high-throughput backend services.",
  )
  .replace("**Languages:** Go, Python, TypeScript, SQL", "**Languages:** Go, Python, TypeScript, Rust, SQL")
  .replace("reducing infrastructure cost by **28%**", "reducing infrastructure cost by **34%**")
  .replace(
    "raising availability of the payments API from 99.9% to **99.99%**",
    "raising availability of the payments API from 99.9% to **99.99%**\n* Partnered with security to roll out mutual TLS across all services with no customer-visible downtime",
  );

// The local calendar date `offset` days from `now`, as YYYY-MM-DD. It matches
// today() in src/scripts/app.ts, which uses the local date, so a step dated
// localDay(now, -1) is overdue at any time of day and in any time zone.
function localDay(now: Date, offset: number): string {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() + offset);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function engineerLibrary(now = new Date()): Library {
  const day = (offset: number) => localDay(now, offset);
  const lib = emptyLibrary();
  lib.settings = {
    ...lib.settings,
    name: "Jordan Rivera",
    toneWords: ["excited", "thrilled", "passionate", "energized"],
    flagDashes: true,
    location: "Springfield",
    mustInclude: ["Meridian Cloud"],
    experienceClaims: [{ area: "distributed systems", years: 10 }],
    teamSizes: [5],
    payFloor: 170000,
  };
  lib.versions = [
    { id: "v-1", n: 1, label: "v1", note: "First version", content: v1, createdAt: day(-30) + "T12:00:00.000Z" },
    { id: "v-2", n: 2, label: "v2", note: "Led with reliability results", content: v2, createdAt: day(-12) + "T12:00:00.000Z" },
  ];
  lib.currentVersion = "v-2";
  const base = { setup: "Remote", bonus: "Unknown", contact: "", url: "", notes: "", createdAt: day(-20), updatedAt: day(-2) };
  lib.applications = [
    { ...base, id: "a-1", company: "Northwind Finance", role: "Staff Software Engineer", status: "Interviewing", appliedOn: day(-20), versionId: "v-1", base: "$185K - $220K", nextStep: "System design interview", nextDate: day(3), bonus: "Mentioned" },
    { ...base, id: "a-2", company: "Tidewater Labs", role: "Senior Backend Engineer", status: "Applied", appliedOn: day(-10), versionId: "v-2", base: "$150K - $165K", nextStep: "", nextDate: "", setup: "Requires relocation" },
    { ...base, id: "a-3", company: "Cobalt Co", role: "Engineering Manager, Platform", status: "Interested", appliedOn: "", versionId: "", base: "", nextStep: "Ask Sam for an intro", nextDate: day(-1) },
    { ...base, id: "a-4", company: "Granite Works", role: "Senior Site Reliability Engineer", status: "Offer", appliedOn: day(-18), versionId: "v-2", base: "$190K - $215K", nextStep: "Reply to the offer", nextDate: day(4), bonus: "Mentioned" },
  ];
  lib.contacts = [
    { id: "c-1", name: "Sam Okafor", company: "Cobalt Co", title: "Director of Engineering", relationship: "Former colleague", reach: "sam@example.com", followUp: day(5), notes: "Offered to pass my resume along.", shares: [{ id: "s-1", versionId: "v-1", date: day(-25), note: "After coffee" }], createdAt: day(-25), updatedAt: day(-25) },
  ];
  lib.headlines = [{ id: "h-1", n: 1, label: "v1", text: "Senior Software Engineer | Distributed systems and platform reliability | 99.99% availability for a payments API", note: "First headline", createdAt: day(-12) + "T12:00:00.000Z" }];
  lib.currentHeadline = "h-1";
  return lib;
}

const productV1 = `# Morgan Ellis
morgan.ellis@example.com | 555.010.0142 | Riverton

## Summary
Product manager with **9+ years in product**, focused on payments and invoicing tools for small businesses.

## Skills
**Product:** discovery, roadmapping, pricing, experimentation
**Data:** SQL, Amplitude, Looker, A/B testing
**Delivery:** Agile, Jira, writing specs, launch planning
**Collaboration:** design partnership, stakeholder updates, customer interviews

## Experience
### Brightline Payments
Senior Product Manager\t2021 - Present
* Led the invoicing redesign, cutting time to first payment by **31%** across **85,000** small business accounts
* Defined pricing and packaging for three plan tiers, raising average revenue per account by **22%**
* Ran **60** customer interviews and an experimentation program that shipped 14 tests in a year
* Managed 4 direct reports across product and design

### Harbor Software
Product Manager\t2017 - 2021
* Launched mobile receipts used by **120,000** businesses within the first year
* Grew weekly active merchants from 18,000 to **41,000** by rebuilding onboarding
* Cut support tickets about failed payments by **38%** with clearer error messages and retry rules
* Wrote specs and ran launch planning for 12 releases with engineering, design and support

### Quarry Analytics
Associate Product Manager\t2015 - 2017
* Built the first self-serve dashboard in Looker, now used by **300** customers
* Raised trial-to-paid conversion from 6% to **9%** by testing changes to the signup flow

## Education
State University\tB.A. Economics`;

const productV2 = productV1
  .replace(
    "focused on payments and invoicing tools for small businesses.",
    "focused on helping small businesses get paid faster through payments and invoicing.",
  )
  .replace("**Data:** SQL, Amplitude, Looker, A/B testing", "**Data:** SQL, Amplitude, Looker, A/B testing, forecasting")
  .replace("raising average revenue per account by **22%**", "raising average revenue per account by **27%**")
  .replace(
    "* Managed 4 direct reports across product and design",
    "* Partnered with finance and engineering to launch instant payouts, now **18%** of payment volume\n* Managed 4 direct reports across product and design",
  );

export function productLibrary(now = new Date()): Library {
  const day = (offset: number) => localDay(now, offset);
  const lib = emptyLibrary();
  lib.settings = {
    ...lib.settings,
    name: "Morgan Ellis",
    toneWords: ["excited", "thrilled", "passionate", "energized"],
    flagDashes: true,
    location: "Riverton",
    mustInclude: ["Brightline Payments"],
    experienceClaims: [{ area: "product", years: 9 }],
    teamSizes: [4],
    payFloor: 150000,
  };
  lib.versions = [
    { id: "v-1", n: 1, label: "v1", note: "First version", content: productV1, createdAt: day(-30) + "T12:00:00.000Z" },
    { id: "v-2", n: 2, label: "v2", note: "Led with payments results", content: productV2, createdAt: day(-12) + "T12:00:00.000Z" },
  ];
  lib.currentVersion = "v-2";
  const base = { setup: "Remote", bonus: "Unknown", contact: "", url: "", notes: "", createdAt: day(-20), updatedAt: day(-2) };
  lib.applications = [
    { ...base, id: "a-1", company: "Northwind Finance", role: "Group Product Manager", status: "Interviewing", appliedOn: day(-20), versionId: "v-1", base: "$175K - $200K", nextStep: "Product sense interview", nextDate: day(3), bonus: "Mentioned" },
    { ...base, id: "a-2", company: "Tidewater Labs", role: "Senior Product Manager", status: "Applied", appliedOn: day(-10), versionId: "v-2", base: "$130K - $145K", nextStep: "", nextDate: "", setup: "Requires relocation" },
    { ...base, id: "a-3", company: "Cobalt Co", role: "Product Lead, Payments", status: "Interested", appliedOn: "", versionId: "", base: "", nextStep: "Ask Priya for an intro", nextDate: day(-1) },
    { ...base, id: "a-4", company: "Granite Works", role: "Senior Product Manager", status: "Offer", appliedOn: day(-18), versionId: "v-2", base: "$165K - $185K", nextStep: "Reply to the offer", nextDate: day(4), bonus: "Mentioned" },
  ];
  lib.contacts = [
    { id: "c-1", name: "Priya Nair", company: "Cobalt Co", title: "VP of Product", relationship: "Former colleague", reach: "priya@example.com", followUp: day(5), notes: "Offered to pass my resume along.", shares: [{ id: "s-1", versionId: "v-1", date: day(-25), note: "After coffee" }], createdAt: day(-25), updatedAt: day(-25) },
  ];
  lib.headlines = [{ id: "h-1", n: 1, label: "v1", text: "Senior Product Manager | Payments and invoicing for small businesses | Brightline Payments", note: "First headline", createdAt: day(-12) + "T12:00:00.000Z" }];
  lib.currentHeadline = "h-1";
  return lib;
}

const customerV1 = `# Riley Novak
riley.novak@example.com | 555.010.0167 | Lakeside

## Summary
Customer success manager with **8+ years in customer success**, focused on onboarding, renewals and long-term relationships with B2B software customers.

## Skills
**Tools:** Salesforce, Gainsight, Zendesk, HubSpot
**Practices:** onboarding, renewals, account planning, executive business reviews
**Data:** health scores, churn analysis, SQL basics, Looker
**Collaboration:** product feedback loops, sales handoffs, support escalations

## Experience
### Fernbrook Software
Senior Customer Success Manager\t2021 - Present
* Owned a book of **42** enterprise accounts worth **$6.8M** in yearly recurring revenue
* Raised net revenue retention for the book from 104% to **112%** through renewal planning and expansion plays
* Cut average onboarding time from 9 weeks to **5 weeks** with a shared launch plan and weekly check-ins
* Led the customer success pod with 3 direct reports; ran hiring, coaching and quarterly account reviews

### Tallgrass Systems
Customer Success Manager\t2018 - 2021
* Managed **75** mid-market accounts with a **96%** gross renewal rate
* Reduced logo churn from 11% to **6%** by building an early-warning health score with the data team
* Raised customer satisfaction scores from 82 to **91** after redesigning the support escalation path

### Copperline Labs
Customer Support Specialist\t2016 - 2018
* Answered **1,500** tickets a quarter with a median first response time of 2 hours
* Wrote **40** help center articles that cut repeat tickets about billing by **25%**

## Education
State University\tB.A. Communications
`;

const customerV2 = customerV1
  .replace(
    "focused on onboarding, renewals and long-term relationships with B2B software customers.",
    "focused on retention and expansion for B2B software customers, from onboarding to renewal.",
  )
  .replace("**Tools:** Salesforce, Gainsight, Zendesk, HubSpot", "**Tools:** Salesforce, Gainsight, Zendesk, HubSpot, Gong")
  .replace("from 104% to **112%**", "from 104% to **118%**")
  .replace(
    "* Cut average onboarding time",
    "* Built the renewal forecast that finance now uses, accurate to within **3%** of booked revenue each quarter\n* Cut average onboarding time",
  );

export function successLibrary(now = new Date()): Library {
  const day = (offset: number) => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);
  const lib = emptyLibrary();
  lib.settings = {
    ...lib.settings,
    name: "Riley Novak",
    toneWords: ["excited", "thrilled", "passionate", "energized"],
    flagDashes: true,
    location: "Lakeside",
    mustInclude: ["Fernbrook Software"],
    experienceClaims: [{ area: "customer success", years: 8 }],
    teamSizes: [3],
    payFloor: 140000,
  };
  lib.versions = [
    { id: "v-1", n: 1, label: "v1", note: "First version", content: customerV1, createdAt: day(-30) + "T12:00:00.000Z" },
    { id: "v-2", n: 2, label: "v2", note: "Led with retention results", content: customerV2, createdAt: day(-12) + "T12:00:00.000Z" },
  ];
  lib.currentVersion = "v-2";
  const base = { setup: "Remote", bonus: "Unknown", contact: "", url: "", notes: "", createdAt: day(-20), updatedAt: day(-2) };
  lib.applications = [
    { ...base, id: "a-1", company: "Northwind Finance", role: "Customer Success Lead", status: "Interviewing", appliedOn: day(-20), versionId: "v-1", base: "$150K - $175K", nextStep: "Panel with the VP of Customer Success", nextDate: day(3), bonus: "Mentioned" },
    { ...base, id: "a-2", company: "Tidewater Labs", role: "Senior Customer Success Manager", status: "Applied", appliedOn: day(-10), versionId: "v-2", base: "$115K - $130K", nextStep: "", nextDate: "", setup: "Requires relocation" },
    { ...base, id: "a-3", company: "Cobalt Co", role: "Director of Customer Success", status: "Interested", appliedOn: "", versionId: "", base: "", nextStep: "Ask Dana for an intro", nextDate: day(-1) },
    { ...base, id: "a-4", company: "Granite Works", role: "Customer Success Manager, Enterprise", status: "Offer", appliedOn: day(-18), versionId: "v-2", base: "$145K - $165K", nextStep: "Reply to the offer", nextDate: day(4), bonus: "Mentioned" },
  ];
  lib.contacts = [
    { id: "c-1", name: "Dana Whitfield", company: "Cobalt Co", title: "VP of Customer Success", relationship: "Former colleague", reach: "dana@example.com", followUp: day(5), notes: "Offered to pass my resume along.", shares: [{ id: "s-1", versionId: "v-1", date: day(-25), note: "After coffee" }], createdAt: day(-25), updatedAt: day(-25) },
  ];
  lib.headlines = [{ id: "h-1", n: 1, label: "v1", text: "Senior Customer Success Manager | Retention and renewals for B2B software | 118% net revenue retention", note: "First headline", createdAt: day(-12) + "T12:00:00.000Z" }];
  lib.currentHeadline = "h-1";
  return lib;
}

export const SAMPLES: Sample[] = [
  { id: "engineer", label: "Software engineer", role: "software engineer", build: engineerLibrary },
  { id: "product", label: "Product manager", role: "product manager", build: productLibrary },
  { id: "success", label: "Customer success", role: "customer success manager", build: successLibrary },
];

// The sample the app loads today: the engineer.
export function sampleLibrary(now = new Date()): Library {
  return engineerLibrary(now);
}
