// The engineer sample with every section filled in: applications at four stages (one below the pay
// floor, one that requires relocation, one with an overdue next step), a contact and a headline.
// Only the tests use it. The app's own samples are a resume and its checks.
import { SAMPLES, localDay } from "./sample";
import type { Library } from "./types";

export function filledLibrary(now = new Date()): Library {
  const day = (offset: number) => localDay(now, offset);
  const lib = SAMPLES[0].build(now);
  Object.assign(lib.settings, { location: "Springfield", payFloor: 170000 });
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
