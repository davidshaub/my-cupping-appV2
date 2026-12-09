// Helpers for the Osito Mode "Panel Reports" list. The server sends light summaries
// ({ id, title, createdAt, coffeeCount, names, ositoIds, cuppers }); nothing here shows the long report ID.
const fold = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const panelReportDate = report => {
  const date = report?.createdAt ? new Date(report.createdAt) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

export const panelReportDateLabel = report => {
  const date = panelReportDate(report);
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};

export const panelReportName = report => report?.title?.trim() || (report?.names || []).join(', ') || 'Untitled report';

// Every typed word must appear somewhere in the report's name, coffee names, Osito IDs, cuppers or date.
export const filterPanelReports = (reports, query) => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return reports;
  return reports.filter(report => {
    const haystack = fold([report.title, ...(report.names || []), ...(report.ositoIds || []), ...(report.cuppers || []), panelReportDateLabel(report)].join(' '));
    return words.every(word => haystack.includes(word));
  });
};
