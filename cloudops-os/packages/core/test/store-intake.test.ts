import { describe, expect, it } from "vitest";
import { chapterWithRoom, classifyQuestion, copiedFrom, coverage, intakeIssues, nextOrderStatus, orderAmountPaise, originalsPrompt, parseQuestions, saleIssues, similarQuestion } from "../src/index.js";

const SAMPLE = `
QUESTION NO: 1
Which AWS service lets you run code without managing servers?
A. Amazon EC2
B. AWS Lambda
C. Amazon RDS
Answer: B
Explanation: Lambda runs code on demand.
You pay only when it runs.

2) A solutions architect must design a highly available web tier across two
Availability Zones. Which TWO actions should the architect take? (Choose two)
(a) Use one large instance
(b) Use an Auto Scaling group across
    two zones
(c) Put an Application Load Balancer in front
(d) Use a single subnet
Correct Answers: B, C
Reference: https://example.com

Q3. What does IAM stand for?
A) Identity and Access Management
B) Internet Access Module
`;

describe("question intake", () => {
  const qs = parseQuestions(SAMPLE);
  it("reads the common formats", () => {
    expect(qs.map((q) => q.n)).toEqual([1, 2, 3]);
    expect(qs[0]!.options.map((o) => o.correct)).toEqual([false, true, false]);
    expect(qs[0]!.explanation).toBe("Lambda runs code on demand. You pay only when it runs.");
    expect(qs[1]!.options.map((o) => o.correct)).toEqual([false, true, true, false]);
    expect(qs[1]!.options[1]!.text).toBe("Use an Auto Scaling group across two zones");
    expect(qs[1]!.prompt).toMatch(/Availability Zones/);
    expect(qs.every((q) => !q.problems.length && !q.copied)).toBe(true);
  });
  it("reads run-together and starred answers, and keeps numbered steps in the question", () => {
    expect(parseQuestions("1. Pick\nA. one\nB. two\nC. three\nAnswer: AC")[0]!.options.map((o) => o.correct)).toEqual([true, false, true]);
    expect(parseQuestions("1. Pick\nA. one\n*B. two")[0]!.options[1]!.correct).toBe(true);
    const steps = parseQuestions("1. A team does this:\n1. Creates a role\n2. Attaches it\nWhat is missing?\nA. x\nB. y");
    expect(steps).toHaveLength(1);
    expect(steps[0]!.prompt).toMatch(/Creates a role[\s\S]*Attaches it/);
  });
  it("does not read an option that starts with a letter as an answer", () => {
    expect(parseQuestions("1. Pick\nA. Answer the call\nB. A second one\nAnswer: A")[0]!.options.map((o) => o.text)).toEqual(["Answer the call", "A second one"]);
  });
  it("never invents an answer", () => {
    expect(qs[2]!.options.some((o) => o.correct)).toBe(false);
    expect(intakeIssues(qs[2]!)).toEqual(["Mark the correct answer.", "Explain the answer."]);
    expect(parseQuestions("1. Pick\nA. one\nB. two\nAnswer: D")[0]!.problems.join()).toMatch(/doesn't match/);
  });
  it("sorts by exam and level", () => {
    expect(classifyQuestion(qs[0]!)).toMatchObject({ exam: "clf", level: "beginner", service: "Lambda" });
    expect(classifyQuestion(qs[1]!)).toMatchObject({ exam: "saa", domain: "Design Resilient Architectures", service: "EC2" });
    expect(classifyQuestion({ prompt: "A CloudOps engineer sees an alarm that an EC2 instance fails its status check. What should they do?", options: [] }).exam).toBe("soa");
    expect(classifyQuestion({ prompt: "A developer calls DynamoDB with the SDK and gets a throttling exception. How should the application code handle it?", options: [] }).exam).toBe("dva");
  });
  it("stops copied exam material", () => {
    expect(copiedFrom("Visit ExamTopics for more")).toBe("ExamTopics");
    expect(copiedFrom("Latest dumps PDF")).toBe("an exam dump");
    expect(copiedFrom("A team stores a nightly database dump in S3.")).toBeNull();
    const c = parseQuestions("1. Which?\nA. x\nB. y Most Voted\nAnswer: B")[0]!;
    expect(intakeIssues(c)[0]).toMatch(/original question/);
    expect(originalsPrompt(coverage(qs))).not.toContain(qs[1]!.prompt.slice(0, 40));
  });
  it("finds repeats and room in a book", () => {
    expect(similarQuestion("Which AWS service runs code without servers?", "Which AWS service runs code, without servers")).toBe(true);
    expect(similarQuestion("What is S3?", "Which database is serverless?")).toBe(false);
    const b = { id: "b" }, full = { id: "1", ebookId: "b", kind: "questions", order: 1, questions: Array(80).fill(0) }, some = { id: "2", ebookId: "b", kind: "questions", order: 2, questions: [0] };
    expect(chapterWithRoom(b, [full, some])?.id).toBe("2");
    expect(chapterWithRoom(b, [full])).toBeNull();
  });
});

describe("store rules", () => {
  const book = { visibility: "public", visibilityApprovedAt: "x", status: "published", priceInr: 499, discountPercent: 20 };
  const ch = [{ status: "final", kind: "questions", questions: [{ prompt: "p", explanation: "because", options: [{ correct: true }, {}] }] }];
  it("sells only finished, priced books", () => {
    expect(saleIssues(book, ch)).toEqual([]);
    expect(saleIssues({ ...book, status: "ready" }, ch).join()).toMatch(/Published/);
    expect(saleIssues({ ...book, priceInr: undefined }, ch).join()).toMatch(/price/);
    expect(saleIssues(book, [{ ...ch[0]!, status: "draft" }]).join()).toMatch(/1 left/);
    expect(saleIssues(book, [{ status: "final", questions: [{ options: [{}, {}] }] }]).join()).toMatch(/needs an answer/);
    expect(saleIssues(book, [...ch, { status: "final", body: "Real exam questions inside" }]).join()).toMatch(/exam dumps or real/);
  });
  it("charges the discounted price in paise", () => {
    expect(orderAmountPaise(book)).toBe(39900);
    expect(() => orderAmountPaise({})).toThrow();
  });
  it("never un-refunds or un-pays an order", () => {
    expect(nextOrderStatus("created", "paid")).toBe("paid");
    expect(nextOrderStatus("paid", "failed")).toBe("paid");
    expect(nextOrderStatus("failed", "paid")).toBe("paid");
    expect(nextOrderStatus("refunded", "paid")).toBe("refunded");
  });
});
