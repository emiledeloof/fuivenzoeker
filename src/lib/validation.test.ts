import assert from "node:assert/strict";
import { test } from "node:test";
import { isUuid, parseEvent, slugify } from "./validation.ts";

const valid = {
  title: " Winterfuif ",
  description: "",
  startsAt: "2026-12-27T21:00",
  endsAt: "2026-12-28T03:00",
  venue: "Parochiezaal",
  address: "Kerkstraat 1",
  city: "Gent",
  province: "oost-vlaanderen",
  minimumAge: "",
  doorPrice: "",
  doorPayment: "",
  cloakroom: "",
  transport: "",
};

function parse(changes: Partial<typeof valid> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...valid, ...changes })) form.set(key, value);
  return parseEvent(form);
}

test("a valid event is trimmed and gets Belgian times", () => {
  const { values } = parse();
  assert.equal(values?.title, "Winterfuif");
  assert.equal(values?.startsAt.toISOString(), "2026-12-27T20:00:00.000Z");
  assert.equal(values?.minimumAge, null);
  assert.equal(parse({ minimumAge: "16" }).values?.minimumAge, 16);
});

test("an empty price is unknown and 0 is free", () => {
  assert.equal(parse().values?.doorPrice, null);
  assert.equal(parse({ doorPrice: "0" }).values?.doorPrice, 0);
  assert.equal(parse({ doorPrice: " 5,50 " }).values?.doorPrice, 550);
  assert.equal(parse().values?.doorPayment, null);
  assert.equal(parse({ doorPayment: "both" }).values?.doorPayment, "both");
});

test("invalid events are refused", () => {
  for (const changes of [
    { title: " " },
    { title: "x".repeat(121) },
    { description: "\0" },
    { startsAt: "straks" },
    { endsAt: valid.startsAt },
    { city: "" },
    { province: "toString" },
    { minimumAge: "0" },
    { minimumAge: "-1" },
    { doorPrice: "-5" },
    { doorPrice: "500" },
    { doorPayment: "bitcoin" },
    { cloakroom: "x".repeat(101) },
    { transport: "x".repeat(501) },
  ]) {
    assert.ok(parse(changes).error, JSON.stringify(changes));
  }
  assert.ok(parseEvent(new FormData()).error);
});

test("slugs hold only plain letters, digits and dashes", () => {
  assert.equal(slugify("Fuif van 't Jaar: Één & al!"), "fuif-van-t-jaar-een-al");
  assert.equal(slugify("🎉"), "");
});

test("only a full uuid is an id", () => {
  assert.ok(isUuid("3f2504e0-4f89-41d3-9a0c-0305e82c3301"));
  assert.ok(!isUuid("3f2504e0"));
  assert.ok(!isUuid(["3f2504e0-4f89-41d3-9a0c-0305e82c3301"]));
});
