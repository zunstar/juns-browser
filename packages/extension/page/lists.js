// Lists of options: which one a client means, and how the page hears of the choice.
globalThis.pageLists = (() => {
  const { CHANGED } = pageFields;
  const { enterOnce, noted, settled, tell, visit } = pageCursor;

  // How clients call an option. The same words often stand in several groups.
  const groupOf = (option) => option.closest("optgroup")?.label || "";
  const called = (option) => [groupOf(option), option.label].filter(Boolean).join(" > ");
  // The best way to understand the words wins. Codes behind the names count only where the words name nothing,
  // because clients do not see them: 3 in a list of months is 3월, not the fourth one with the code 3.
  function optionFor(el, wanted) {
    if (el.tagName !== "SELECT") return { error: "Not a list. Click it, then click the option." };
    const options = Array.from(el.options), names = (some) => some.slice(0, 20).map((one) => hidePrivate(called(one)).slice(0, 60));
    const isCode = !options.some((one) => showsText(one.label, wanted)) && !(/^\d+$/.test(wanted) && options.some((one) => /\d/.test(one.label)));
    const ways = [(one) => sameText(one.label, wanted), (one) => [called(one), `${groupOf(one)} ${one.label}`].some((name) => sameText(name, wanted)),
      (one) => namesIt(one.label, wanted), (one) => isCode && one.value === wanted];
    const found = ways.map((fits) => options.filter(fits)).find((some) => some.length);
    if (!found) return { error: `No single option matches "${wanted}". Options: ` + names(options).join(", "), missing: true };
    // Pages leave out a choice by switching it off or by hiding it.
    const free = found.filter((one) => !pageDisabled(one) && getComputedStyle(one).display !== "none"), [first] = names(found);
    if (free.length === 1) return { option: free[0] };
    if (!free.length) return { error: `"${first}" is disabled.` };
    return { error: `${free.length} options match "${wanted}": ${names(free).join(", ")}. ` + (new Set(names(free)).size > 1 ? "Repeat this with one of these names." : "Nothing tells them apart, so the user has to choose.") };
  }

  // Some lists load only when the cursor comes, others a while after something else was chosen.
  async function choose(el, wanted) {
    const { option, error, missing } = optionFor(el, wanted);
    if (missing) {
      await enterOnce(el);
      // Whether what came now is risky was not asked yet. A list with nothing to choose from is still on its way.
      return el.isConnected && optionFor(el, wanted).missing ? { retry: error, brief: el.options.length > 1 } : { retry: CHANGED };
    }
    if (error) return { error };
    if (option.selected && el.selectedOptions.length === 1) return { dispatched: true };
    // The risk was asked about by this name, and pages often rename an option in place.
    const { label } = option;
    return visit(el, async () => {
      const now = optionFor(el, wanted);
      if (now.option?.label !== label) return { retry: CHANGED };
      const { value } = now.option;
      await pick(el, now.option);
      return { dispatched: true, ...(!Array.from(el.selectedOptions).some((one) => one.value === value) && { differs: true }) };
    });
  }
  // This one alone, as with a plain click in a list for several. True if that is new.
  function chooseOnly(select, option) {
    const isNew = !option.selected || select.selectedOptions.length > 1;
    select.selectedIndex = option.index;
    return isNew;
  }
  async function pick(select, option) {
    chooseOnly(select, option);
    await tellChoice(select);
  }
  async function tellChoice(select) {
    tell(select, "input");
    await settled();
    tell(select, "change");
    noted(select);
    await settled();
  }

  function nextOption(select, down) {
    const options = Array.from(select.options), at = select.selectedIndex;
    return (down ? options.slice(at + 1) : options.slice(0, Math.max(at, 0)).reverse()).find((one) => !pageDisabled(one));
  }
  function chooseNext(select, down) {
    const next = nextOption(select, down);
    return next && pick(select, next);
  }

  return { choose, chooseNext, chooseOnly, nextOption, optionFor, tellChoice };
})();
