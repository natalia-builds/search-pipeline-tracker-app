// A made-up job seeker, so people can try the app before entering their own details.
// The settings below are written to match the resume text, so each check passes on purpose:
// "10+ years in distributed systems" matches the experience claim, "5 direct reports" matches the
// team size, and "Meridian Cloud" is the required phrase. The text avoids em and en dashes and
// the default words to avoid.
import { emptyLibrary, type Library } from "./types";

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
### Meridian Cloud
Senior Software Engineer, Platform\t2021 - Present
* Redesigned the event-processing pipeline (Go, Kafka), cutting p99 latency from 2.4s to **380ms** at **45,000** events per second
* Led the move of 40 services from virtual machines to Kubernetes, reducing infrastructure cost by **28%** and deploy time from 45 minutes to 6
* Introduced service-level objectives and error-budget alerts, raising availability of the payments API from 99.9% to **99.99%**
* Tech lead for the platform team, with 5 direct reports; ran hiring, onboarding and quarterly planning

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

export function sampleLibrary(now = new Date()): Library {
  const day = (offset: number) => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);
  const lib = emptyLibrary();
  lib.settings = {
    ...lib.settings,
    name: "Jordan Rivera",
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
