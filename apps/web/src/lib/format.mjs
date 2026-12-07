export function formatDate(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function shortAddr(value) {
  if (!value) return '';
  if (value.length <= 16) return value;
  return value.slice(0, 8) + '…' + value.slice(-6);
}

export function projectAgeLabel(ageDays) {
  if (!Number.isFinite(ageDays) || ageDays < 0) return '—';
  if (ageDays < 30) return ageDays + 'd';
  if (ageDays < 365) return Math.floor(ageDays / 30.4375) + ' mo';
  const years = Math.floor(ageDays / 365.25);
  const months = Math.floor((ageDays - years * 365.25) / 30.4375);
  return years + 'y' + (months ? ' ' + months + 'mo' : '');
}

export function orderedChainEntries(chainsObj) {
  return Object.entries(chainsObj || {}).sort(([a], [b]) => (a === 'stellar' ? -1 : b === 'stellar' ? 1 : 0));
}

export function downloadText(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
