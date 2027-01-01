// Personal data that turns up on a page by the way, and when two texts count as the same. The worker
// and the pages share these rules.
{
  // Phone numbers, also the ones that shops hand out for a while and those written for calls from abroad,
  // resident numbers and card numbers.
  const MOBILE = String.raw`(?:1\d|50\d)`, DAY = String.raw`\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])`, GROUP = "(?: ?- ?| )";
  const ABROAD = String.raw`(?:\((?:\+|00)82\)|(?:\+|00)82)[-. ]*(?:\(0\)|0)?${MOBILE}|82[-. ]?0?10`;
  const NUMBERS = String.raw`(?<!\d)(?:${ABROAD}|\(0${MOBILE}\)|0${MOBILE}\)?)[-. ]{0,3}\d{3,4}[-. ]{0,3}\d{4}(?!\d)` +
    String.raw`|\b(?:\d{6}-|${DAY}(?: ?- ?| ))[1-8]\d{6}\b|\b\d{4}${GROUP}\d{4}${GROUP}\d{4}${GROUP}\d{3,4}\b|\b3[47]\d\d[- ]\d{6}[- ]\d{5}\b`;
  // The part before @ is limited because an open-ended search is slow on long text without spaces.
  // A name behind a slash or a bracket, as in /@channel, is no address, and neither is a version or a place,
  // as in react@18.2.0. Some pages write blanks around the sign, or cut an address short.
  const APART = String.raw`(?<![\w.+-])[\w.+-]{1,64}(?: @ ?|@ )[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|kr|jp|cn|io|ai|me|co|edu|gov|info|biz|dev|app)(?![\w-])`;
  const PRIVATE = new RegExp(String.raw`[^\s@]{0,63}[^\s@/"'(<[]@(?=[^\s@]*?(?:\.\p{L}{2}|…|\.\.))[^\s@]\S*|${APART}|${NUMBERS}`, "gu");
  const VALUE = new RegExp(String.raw`(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+|${APART}|${NUMBERS}`, "gu");
  // The way a person sees it. Some pages put marks without a width into words and numbers, or hyphens
  // and blanks that only look like the usual ones.
  globalThis.asSeen = (text) => text.replace(/\p{Cf}/gu, "").replace(/[\p{Pd}\u2212]/gu, "-").replace(/[^\S\n]|[\u115F\u1160\u2800\u3164\uFFA0]/g, " ");
  // File names from a Mac come with their letters taken apart.
  const plain = (text) => asSeen(text.normalize("NFC")).replace(/\s+/g, " ").trim().toLowerCase();
  const swap = (text, other) => {
    const seen = asSeen(text), changed = seen.replace(PRIVATE, other);
    return changed === seen ? text : changed;
  };
  // Leaves what stands around the values, such as the rest of a link.
  const exchange = (text, other) => swap(text, (found) => {
    const rest = found.replace(VALUE, "");
    return rest === found || rest.includes("@") ? other(found) : found.replace(VALUE, other);
  });
  // Writes a hidden value in signs that no page uses, as one piece with a beginning and an end.
  const sealed = (text) => exchange(plain(text), (value) =>
    "\uE000" + Array.from(value, (sign) => String.fromCodePoint(0xF0000 + sign.codePointAt(0) % 0xFFFE)).join("") + "\uE001");

  globalThis.hidePrivate = (text) => swap(text, "[hidden]");
  // A cut through a hidden value would lay its first part open. It leaves no half emoji either.
  globalThis.shorten = (text, most) => {
    if (text.length <= most) return text;
    const seen = asSeen(text.slice(0, 2 * most));
    const cut = Array.from(seen.matchAll(PRIVATE)).find(({ index, 0: found }) => index < most && index + found.length > most);
    return seen.slice(0, cut ? cut.index : most).replace(/[\uD800-\uDBFF]$/, "");
  };
  // Clients may repeat a name the way they got it.
  const asKnown = (text, wanted) => /\[hidden\]/i.test(wanted) ? hidePrivate(text) : text;
  globalThis.sameText = (text, wanted) => plain(asKnown(text, wanted)) === plain(wanted);
  // For selectors. No client can write this sign by chance.
  globalThis.maskPrivate = (text) => exchange(text, () => "\uE000");
  const holds = (text, wanted) => plain(text).includes(plain(wanted)), holdsWhole = (text, wanted) => sealed(text).includes(sealed(wanted));
  // True for a part of a hidden value.
  globalThis.isPiece = (text, part) => holds(text, part) && !holdsWhole(text, part);
  // Someone who knows all of a hidden value can confirm it. Nobody can work it out bit by bit.
  globalThis.showsText = (text, wanted) => {
    const known = asKnown(text, wanted);
    return !wanted || (holds(known, wanted) && holdsWhole(known, wanted));
  };

  // Whether a number goes on where these two parts meet, as between 13, and 000.
  const isNumber = (left, right) => {
    const [before] = /[\d.,]*$/.exec(left), [after] = /^[\d.,]*/.exec(right);
    return (/\d$/.test(before) && /^\d/.test(after)) || Boolean(before && after) && /^(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+)$/.test((before + after).replace(/^[.,]+|[.,]+$/g, ""));
  };
  const isLatin = (left, right) => /\p{Script=Latin}$/u.test(left) && /^\p{Script=Latin}/u.test(right);
  // 미완료 says the opposite of 완료, but 준비완료 does not.
  const isOpposite = (left, right) => /(?<!\p{L})[미비불무]$/u.test(left) && /^\p{Script=Hangul}/u.test(right);
  const isWord = (left, right) => /\p{L}$/u.test(left) && /^\p{L}/u.test(right);
  const ENDING = /^(?:하기|하고|하며|하러|하세요|합니다|할게요|해요|된|됨|은|는|이|가|을|를|의|에|에서|에게|로|으로|와|과|도|만|까지|부터|들|님)(?!\p{L})/u;
  // Every place where a text says these words, with what stands right before and behind.
  const NEAR = 30;
  function* places(text, wanted) {
    if (!showsText(text, wanted)) return;
    const all = sealed(asKnown(text, wanted)), part = sealed(wanted);
    for (let at = all.indexOf(part); at >= 0; at = all.indexOf(part, at + part.length)) yield [all.slice(Math.max(0, at - NEAR), at), part, all.slice(at + part.length, at + part.length + NEAR)];
  }
  const count = (text, wanted, fits) => wanted ? Array.from(places(text, wanted)).filter(fits).length : 1;
  // For checks. 10건 does not say 0건, nor Unpaid Paid.
  globalThis.timesIn = (text, wanted) => count(text, wanted, ([before, part, after]) =>
    ![isNumber, isLatin, isOpposite].some((goesOn) => goesOn(before, part + after)) && !isNumber(before + part, after));
  // For what a step acts on. 비활성화 is not called 활성화, nor Following Follow, but 저장하기 is 저장.
  globalThis.namesIt = (text, wanted) => count(text, wanted, ([before, part, after]) =>
    !isWord(before, part) && !isNumber(before, part + after) && !isNumber(before + part, after) && (!isWord(part, after) || ENDING.test(after))) > 0;
}
