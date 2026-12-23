// The small sign-in window ends up here. It tells the game, which is open in another window, and goes away.
// Google's pages cut the link between the two windows, so this is said to every tab of the site. See docs/ACCOUNTS.md.
const worked = location.search !== '?no';
if (!worked) document.querySelector('p').textContent = 'Signing in did not work. Close this window and try again.';
try {
  const tabs = new BroadcastChannel('soar');
  tabs.postMessage(worked ? 'signed-in' : 'not-signed-in');
} catch { /* the game asks again when it is opened */ }
setTimeout(() => close(), 200);   // some browsers refuse, then the text stays
