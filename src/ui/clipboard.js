// Puts text where it can be pasted from. Resolves to whether that worked.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { return copyByHand(text); }
}

// Pages without https have no clipboard. This old way still works there.
function copyByHand(text) {
  const box = Object.assign(document.createElement('textarea'), { value: text }), had = document.activeElement;
  document.body.append(box);
  box.select();
  const done = document.execCommand('copy');
  box.remove();
  had?.focus?.({ preventScroll: true });
  return done;
}
