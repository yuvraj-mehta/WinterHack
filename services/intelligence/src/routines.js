const appliances =
  /\b(?:geyser|water heater|washing machine|washer|room heater|space heater|water pump|EV charger|electric car charger)\b|गीजर|पंप|वॉशिंग मशीन|हीटर/gi;
export function splitRoutines(text) {
  const matches = [...text.matchAll(appliances)];
  if (matches.length <= 1) return [text];
  if (matches.length > 3) return [];
  const parts = [];
  let pos = 0;
  for (let i = 1; i < matches.length; i++) {
    const previous = matches[i - 1];
    const offset = previous.index + previous[0].length;
    const between = text.slice(offset, matches[i].index);
    const sep = [
      ...between.matchAll(
        /\b(?:and|then|aur|also|plus)\b|और|[;+\n]|(?<!\d),|,(?!\d)|[.](?=\s)/gi,
      ),
    ].at(-1);
    if (!sep) return [];
    parts.push(text.slice(pos, offset + sep.index).trim());
    pos = offset + sep.index + sep[0].length;
  }
  parts.push(text.slice(pos).trim());
  return parts;
}

function militaryTime(t) {
  const m = t.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  if (m[3]) {
    if (!hour || hour > 12) return null;
    hour = (hour % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
  } else if (!m[2] || hour > 23) return null;
  return String(hour).padStart(2, "0") + ":" + (m[2] || "00");
}
export function reconcile(text, fields) {
  const f = { ...fields };

  // Never silently take the first of two different values.
  const select = (regex) => {
    const hits = [...text.matchAll(regex)];
    if (hits.length < 2) return hits[0];
    const last = hits.at(-1);
    const correction = text.slice(hits.at(-2).index, last.index);
    return /\b(?:correction|actually|make that|change to|rather|sorry)\b/i.test(
      correction,
    ) || /\binstead\b/i.test(text.slice(last.index))
      ? last
      : false;
  };
  const span = select(
    /\b(?:between|from)\s+(\d{1,2}(?::\d\d)?(?:\s*[ap]m)?)\s+(?:and|to|until)\s+(\d{1,2}(?::\d\d)?(?:\s*[ap]m)?)\b/gi,
  );
  if (span === false) return null;
  const by = select(
    /\b(?:by|before|until)\s+(\d{1,2}(?::\d\d)?(?:\s*[ap]m)?)\b/gi,
  );
  if (
    by === false ||
    (span && by && militaryTime(span[2]) !== militaryTime(by[1]))
  )
    return null;
  if (span || by) {
    const deadline = militaryTime(span?.[2] ?? by[1]);
    if (deadline) f.deadline = deadline;
    if (span) {
      const earliest = militaryTime(span[1]);
      if (earliest) f.earliestStart = earliest;
      if (!/\bprefer|start(?:ing)? at/i.test(text)) f.preferredStart = "";
    }
  }
  // A deadline alone conveys no permission to start earlier.
  const times =
    text.match(/\b(?:\d{1,2}:\d{2}(?:\s*[ap]m\b)?|\d{1,2}\s*[ap]m\b)/gi) || [];
  if (
    !span &&
    (times.length === 1 ||
      (by && /\b(?:correction|instead|actually|make that)\b/i.test(text))) &&
    (by || /\btak\b|तक/i.test(text)) &&
    !/\b(?:from|after|earliest|prefer|start at)\b/i.test(text)
  ) {
    f.earliestStart = "";
    f.preferredStart = "";
  }
  const watts = select(
    /([+-]?[\d.,]+)\s*(kw|kilowatts?|w|watts?|वाट)(?![a-z])/gi,
  );
  if (watts === false) return null;
  if (watts) {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(watts[1])) return null;
    const value =
      Number(watts[1].replaceAll(",", "")) * (/^k/i.test(watts[2]) ? 1000 : 1);
    if (!Number.isInteger(value) || value < 50 || value > 10000) return null;
    if (f.powerWatts != null && value !== f.powerWatts) f.reviewPower = true;
    f.powerWatts = value;
  } else if (/वाट|\b(?:kw|w|kilowatts?|watts?)\b/i.test(text)) return null;
  else f.powerWatts = 0;
  const duration = select(/\b(\d+(?:\.\d+)?)\s*(min(?:ute)?s?)\b/gi);
  if (duration === false) return null;
  if (duration && !/\bhours?\b/i.test(text))
    f.durationMinutes = Number(duration[1]);
  return f;
}
