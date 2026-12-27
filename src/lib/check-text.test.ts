import assert from "node:assert/strict";
import { test } from "node:test";
import { findListed } from "./check-text.ts";
import { wordList } from "./word-list.ts";

const word = wordList.find((entry) => /^[a-z]{4}$/.test(entry) && entry.includes("oe"))!;
const phrase = wordList.find((entry) => entry.split(" ").length === 4)!;

test("finds every entry as a whole word, whatever the case", () => {
  for (const entry of wordList) {
    assert.ok(findListed(entry), entry);
    assert.ok(findListed(`Hallo (${entry.toUpperCase()})!`), entry);
    const inside = `x${entry.replaceAll(" ", "")}x`;
    assert.equal(findListed(inside), null, inside);
  }
});

test("sees through simple tricks", () => {
  const [first, ...rest] = word;
  const tricks = [
    word.replace("o", "0").replace("e", "3"),
    word.replace("o", "ö").replace("e", "é"),
    word.replace("e", "eeee"),
    `${first}\u200b${rest.join("")}`,
    `@${word}`,
    `_${word}_`,
    `${word}2010`,
    phrase.replaceAll(" ", "  \n"),
  ];
  for (const trick of tricks) assert.ok(findListed(trick), trick);
});

test("shows the text as it was written, with a few words around it", () => {
  assert.equal(findListed(`Eén ${word}!`), `Eén ${word}!`);
  const long = findListed(`${"a ".repeat(100)}${phrase}${" z".repeat(100)}`)!;
  assert.ok(long.includes(phrase) && long.startsWith("…") && long.endsWith("…"));
  assert.ok(long.length < phrase.length + 90);
});

test("survives characters that turn into several words", () => {
  assert.ok(findListed(`\ufdfa \ufdfa ${word}`)?.endsWith(word));
});

test("leaves ordinary texts alone", () => {
  const ordinary = [
    // Towns
    "Aalst, Aarschot, Antwerpen, Asse, Balen, Beernem, Beveren, Boom, Boortmeerbeek, Borgloon, Bree, Brugge, Brussel",
    "Deinze, Dendermonde, Diest, Diksmuide, Dilsen-Stokkem, Eeklo, Erpe-Mere, Essen, Geel, Genk, Gent, Geraardsbergen",
    "Halle, Hamme, Hasselt, Herk-de-Stad, Herne, Heist-op-den-Berg, Hoegaarden, Hoeilaart, Hoeleden, Hoeselt, Hove",
    "Kontich, Kortrijk, Kuurne, Leuven, Lier, Lokeren, Lummen, Maaseik, Mechelen, Moerbeke, Mol, Mortsel, Nekkerspoel",
    "Oostende, Oudenaarde, Peer, Poperinge, Puurs, Reet, Riemst, Roeselare, Schoten, Sint-Niklaas, Staden, Temse",
    "Tielt, Tongeren, Turnhout, Veurne, Vilvoorde, Waregem, Wetteren, Wezembeek-Oppem, Zelzate, Zoersel, Zottegem",
    "Anderlecht, Sint-Jans-Molenbeek, Luik, Namen, Bergen, Doornik, La Louvière, Sexbierum, Kapellen, Pepingen",
    // Names
    "Janet, Kiké, Dick, Fanny, Gaylord, Loes, Joost, Koen, Moes, Hoessein, Mohammed, Fatima, Youssef, Adolf, Wies",
    "Van den Hoeck, De Neve, Van Dyke, De Cock, De Nekker, Kyselka, Hoerée, Slegers, De Poot, Naaktgeboren",
    // Youth organisations
    "Chiro, Scouts en Gidsen Vlaanderen, KSA, KLJ, FOS, JNM, Jeugd Rode Kruis, Chirojeugd, Kazou, Akabe, Roodkapjes",
    "Jeugdhuis De Moeve, Speelclub, Sloebers, Kabouters, Kapoenen, Welpen, Wouters, Jonggivers, Givers, Kerels, Tiptiens",
    // Parties
    "Foute fuif met 2 zalen! Pintjes €2, cola en cocktails te koop. DJ Bom schiet confetti. Shots 1+1 gratis tot 23u.",
    "Kom verkleed als cowboy of piraat. Schieten op de kermis, zuipen mag, maar drink met mate. Verdomme, wat een feest!",
    "Geen drugs, geen wapens. Coke of Fanta aan de bar. Weed your garden. Speed quiz. Wij verkopen wafels en bonnetjes.",
    "Dit wordt de max, sleep je vrienden mee in de sleet door de sneeuw. We maken je blij, niet dood van de honger.",
    "Last bus en retard. Pendelbus om 1u, 2u en 3u. Vestiaire €1. Bel 0470 12 34 55 of mail info@fuif.example.",
    "Kill the lights, white party, black light. Murder mystery: wie vermoordde de graaf? Pijpen en strepen, pijpajuin.",
    "1312, 88, 455, 5318008, 4 u, B4, H2O, 3e editie, 90's & 00's",
  ];
  for (const text of ordinary) assert.equal(findListed(text), null, text);
});
