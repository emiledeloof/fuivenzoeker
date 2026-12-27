---
title: Languages
description: Dutch and English, their addresses and how to add a text.
sidebar:
  order: 8
---

Dutch has the plain addresses, such as `/fuiven/zomerfuif`. English has the same ones under `/en`. The words in the address stay Dutch.

`src/proxy.ts` picks the language: first the one in the address, then the one chosen with the switch at the bottom of the page, then the one of the browser. Someone who arrives on a Dutch address with an English browser is sent to `/en`.

## Adding a text

1. Add it to `src/messages/nl.ts` and to `src/messages/en.ts`, under the same key. A missing key fails the type check, and a test compares the arguments.
2. Use it with `useTranslations` in a component, or with `getTranslations` on the server.

Write Dutch the Flemish way, with "je". In both languages: short, and no words a sixteen-year-old would have to look up.

## Links

- Link to a page with `Link` from `src/components/link.tsx`, not with the one of Next.js. It keeps the language.
- Redirect with `localeRedirect` from `src/i18n/redirect.ts`.
- Any other address goes through `localePath` from `src/i18n/locales.ts`.

## The language of a person

`user.locale` holds the language for mails. It follows the switch, and the language someone signs in with after choosing one.
