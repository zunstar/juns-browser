// What the words on a page say about a press: whether it may be hard to undo, whether a field sends
// what is typed there, and whether a window has no way back. Only texts come in here, no elements.
{
  // A risky noun may as well name a list, a paper or a state. An English verb says what happens, whatever follows it.
  const LISTS = "목록|내역|관리|조회|현황|상세|번호|날짜|기간|상태|정보|이력|통계|안내|방법|방식|수단|문의|대기|후기|정책|규정|약관|도움말|결과|계좌|한도|금액|건수|수량|순|가능|예정";
  // These say that the button only shows or changes something, but only where nothing else follows.
  const SHOWS = "(?:엑셀\\s*)?(?:검색|찾기|보기|필터|엑셀|다운로드|화면|페이지|창|가이드|수정|편집|인쇄|출력)(?:하기|으로|로)?(?:\\s*(?:열기|닫기))?\\s*$";
  const NOUN = `\\s*(?:${LISTS}|${SHOWS}|회원|고객|서류|완료(?!\\s*(?:하|처리|취소))|[일건중된됨판글물자서함율률액금인기식소](?:은|는|이|가|을|를|의|에|로|으로|와|과|도|만|별|인)?(?![가-힣]))`;
  const PAPER = "(?!\\s+(?:history|list|details?|status|number|date|summary|info|information|management|by|id|methods?|options?|settings|type|totals?|reviews?|polic(?:y|ies)|forms?)\\b)";
  // Order 1001 is one of many, Order 2 items is a deed, and so is Transfer 500.
  const NUMBERED = "(?!\\s*#\\s*\\d)", COUNTED = `${NUMBERED}(?!\\s*\\d[\\d.,]*(?![\\d.,]|\\s*(?:(?:items?|pcs|pieces?|units?|tickets?|copies|more|usd|eur|gbp|jpy|krw|won|dollars?|euros?|pounds?)\\b|[$€£¥₩원])))`;
  const SHOWN = "(?<!\\b(?:view|track|sort|my|your|see|show|find|search|last|recent|previous|past|current|highest|file|bank|wire|data|(?:back|return) to)\\s)";

  // 운동의 and 아동의 are about sports and children, 해지는 often says what becomes of something.
  const AGREES = "(?<![운활아행이감노변작협부미비충율]|(?<!제)공)동의";
  const ENDS = `(?:삭제|탈퇴|폐기)(?!${NOUN})|(?:(?<![가-힣])|계약|구독|보험|약정|서비스|회원|카드|결제|이체|요금제|멤버십|중도|청약|적금|예금|상품)해지(?!${NOUN})`;
  const DELETES = new RegExp(`${ENDS}|\\b(?:delete|remove|unsubscribe|destroy|terminate|erase|deactivate)\\b`, "i");
  const LASTS = new RegExp([DELETES.source,
    `(?<!미)(?:결제|주문|구매|매수|매도|입찰|송금|이체|출금|입금|납부|충전|환불|발송|전송|게시|발행|제출|승인|신청|예약|예매|배포|롤백|구독|후원|기부|투표|서명|확정|제거)(?!${NOUN})`,
    `${AGREES}(?!${NOUN})`, "(?<!내)보내기|선물하기|지원하기|입사\\s*지원|결재\\s*(?:하기|올리기|요청)|상신|비우기|[가-힣]\\s*지우기|강퇴|추방|반려(?=\\s*(?:하기|처리|$))",
    "(?:멤버|회원|사용자|참가자|참여자|팀원|직원)\\s*내보내기|(?:방|그룹|모임|팀|밴드|카페|스페이스|서버|채널)(?:에서)?\\s*나가기",
    "(?:주문|결제|구매|예약|예매|신청|승인|발송|송금|이체|구독|계약|입찰|매수|매도)[가-힣\\s]{0,8}취소(?!\\s*(?:" + LISTS + "))",
    "(?:데이터|계정|설정|비밀번호|암호|기기|시스템|서버|공장|기록|db)\\s*초기화|(?:계정|회원|이용|사용|사용자|서비스|판매|노출|광고)\\s*정지",
    "(?:글|리뷰|후기|문의)\\s*(?:등록|올리기|남기기)",
    "\\b(?:pay|buy|withdraw|send|agree|accept|deploy|roll ?back|merge|check ?out|donate|subscribe|reserve|vote|discard)\\b|\\b(?:publish|submit|approve)\\b(?!\\s+(?:date|status|history)\\s*$)",
    `\\b(?:place|complete|confirm|finish|make|process) (?:my |your |the |this |an? )?(?:\\w+ )?(?:order|purchase|bid|booking|reservation|payment|transfer|transaction|donation|deposit|subscription)\\b${PAPER}`,
    "\\brenew (?:my |your |the |this )?(?:\\w+ )?(?:subscription|membership|plan|licen[cs]e)\\b|\\bstart (?:my |your |the |a )?(?:paid|premium|subscription|membership)\\b",
    "\\bsign\\b(?![\\s-]*(?:in|up|out|on|off|into)\\b)|\\b(?:apply (?:now|for)|upgrade (?:now|plan|to)|book (?:now|an?|the|this|it|my|your|tickets?|online))\\b",
    "\\b(?:empty (?:the |your )?(?:trash|bin|cart|basket|folder)|drop (?:table|database|index|column|collection)|reset (?:all|data|account|database|everything|password|settings)|leave (?:the |this )?(?:group|team|channel|server|room|workspace|chat))\\b",
    "\\b(?:cancel|close|disable) (?:my |your |the |this )?(?:\\w+ )?(?:account|subscription|order|membership|booking|reservation|plan|appointment|payment|transfer)\\b",
    `${SHOWN}\\b(?:order\\b${COUNTED}|(?:purchase|transfer|refund|payment|bid)\\b${NUMBERED})${PAPER}`,
    `(?:^|\\b(?:and|to)\\s+|&\\s*)post\\b${COUNTED}${PAPER}`].join("|"), "i");
  const CONSENTS = new RegExp(`${AGREES}|\\b(?:agree|accept|consent)`, "i");

  // Saying no, taking a filter off, and the topics of a help page.
  const HARMLESS = new RegExp(["[가-힣]+지\\s*않[가-힣]*|[가-힣]+\\s*안\\s*(?:함|하|할|해)[가-힣]*|동의\\s*(?:거부|거절|철회)|\\b(?:don['\u2019]?t|do not|never|without) \\w+",
    "(?:검색어|검색 기록|검색 조건|필터|입력(?: 내용)?)\\s*(?:삭제|제거|비우기|지우기|초기화)|\\bremove (?:all |the |this )?filters?\\b",
    "^(?:shipping|delivery|returns?|billing) (?:and|&) (?:payments?|refunds?)$|^(?:payments?|refunds?) (?:and|&) (?:shipping|delivery|returns?|billing)$|주문\\s*[/·ㆍ]?\\s*배송|(?:배송|교환|반품|취소|환불|문의)(?:\\s*[/·ㆍ,]\\s*(?:배송|교환|반품|취소|환불|문의))+"].join("|"), "gi");
  const LISTED = new RegExp(`(?:${LISTS})(?:\\s*보기)?[^\\p{L}]*$`, "u"), ACTS = /(?:하고|하기|하며|\s후)(?![가-힣])/;
  const QUESTION = /(?:나요|가요|싶어요)\s*\??$|(?:언제|어떻게|왜|어디|무엇|얼마|어느).*(?:요|\?)$|^(?:how|what|when|where|why|who|which|can|do|does|is|are|should)\b.*\?$/i;
  const without = (text) => text.replace(HARMLESS, " ");
  const isTitle = (text) => QUESTION.test(text) || (LISTED.test(text) && !ACTS.test(text));

  // Icons go by the code around them. A handler that takes a notice off the page says remove as well, and a
  // picture in the code itself may spell anything.
  const TRASH = /trash|delete|(?<!\.)remove(?!\s*(?:all\s*)?(?:class|attribute|child|event|filter|chip|tag|toast|popup|notice|banner))|삭제|휴지통|🗑|(?<![a-z])(?:del|bin)(?![a-z])/iu;
  const SENDS = /(?<![a-z])send(?![a-z])|paper[- ]?plane|전송|보내기/i;
  const DEED = /(?<![a-z])(?:delete|del|remove|cancel|approve|reject|confirm|refund|withdraw|unsubscribe|destroy|clear|empty|drop)(?![a-z])/i;
  const apart = (code) => code.replace(/(?<=[a-z\d])(?=[A-Z])/g, " ");

  // A button often names what the next press does. Who says 알림 받기 does not mean 알림 받기 해제.
  const OPPOSITE = /해제|취소|안\s*함|않|끄기|중지|중단|그만|거부|\b(?:cancel|stop|undo|don['\u2019]?t|not|disable|remove|off)\b/i;
  const FINAL = /(?:되돌릴|복구할|취소할)\s*수\s*없|복구(?:되지\s*않|가\s*불가)|영구(?:적으로|히)?\s*(?:삭제|제거)|\b(?:can(?:not|['\u2019]?t)|unable to) (?:be )?(?:undo|undone|revers|recover|restor)|\bpermanent|\birreversibl/i;
  const DECLINES = /^(?:(?:취소|닫기|뒤로(?: ?가기)?|돌아가기|나중에|cancel|close|back|go back|dismiss|not now|never ?mind)$|아니|아뇨|no\b|keep\b)/i;
  const CHAT = /메시지|댓글|답글|답장|채팅|쪽지|대화|물어|한마디|할 말|남겨|의견|내용을 입력|message|comment|reply|chat|\b(?:say|ask|write)\b|type here/i;
  const SEARCH = /검색|찾기|search|find/i;

  // Many Korean pages spread short words out. The names of drawn icons have a line for a blank.
  const SPREAD = /(?<!\p{L})\p{Script=Hangul}(?: \p{Script=Hangul})+(?!\p{L})/gu;
  const spoken = (text) => asSeen((text || "").normalize("NFC")).replace(/[\s_]+/g, " ").trim().replace(SPREAD, (letters) => letters.replaceAll(" ", ""));

  globalThis.pageRisk = {
    spoken,
    // A cross is often written as a letter.
    hasWords: (text) => /[\p{L}\p{N}]/u.test(spoken(text).replace(/^x$/i, "")),
    lasts: (text) => !isTitle(text) && LASTS.test(without(text)),
    deletes: (text) => !isTitle(text) && DELETES.test(without(text)),
    consents: (text) => CONSENTS.test(without(text)),
    declines: (text) => DECLINES.test(text),
    turnsBack: (name, wanted) => OPPOSITE.test(name) && !OPPOSITE.test(wanted),
    // What these say depends on where they stand.
    publishes: (text) => /^(?:등록|남기기|올리기|작성|댓글|답글)(?:하기)?$|^(?:comment|reply)$/i.test(text),
    isState: (text) => /^(?:삭제|탈퇴|해지|폐기)$/.test(text),
    isBulk: (text) => /작업|동작|처리|일괄|선택한|bulk|action/i.test(text),
    isFinal: (text) => FINAL.test(asSeen(text)),
    isChat: (text) => CHAT.test(asSeen(text)) && !SEARCH.test(asSeen(text)),
    isSearch: (text) => SEARCH.test(asSeen(text)) && !CHAT.test(asSeen(text)),
    isRiskyIcon: (code) => [TRASH, SENDS].some((one) => one.test(apart(code.replace(/data:[^"')]*/g, "")))),
    isDeed: (address) => DEED.test(apart(address)),
  };
}
