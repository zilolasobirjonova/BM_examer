import { FiAward } from 'react-icons/fi';
import { useT } from '../../i18n';
import { formatPoints } from '../../utils/formatScore';
import { cellPercent, columnHeading, scoreTone, summaryHeading } from '../../utils/classSummary';
import './ClassSummaryTable.css';

/**
 * Sinf jamlama jadvali (semantik <table>): №, F.I.O, har fan uchun ustun, "Umumiy", "%"; pastda "Samaradorlik (%)" qatori.
 * 1-o'rin qatori ajratilgan (fon + belgi + ekran o'quvchi uchun matn). Ball rangi foizga qarab (yashil/to'q sariq/ko'k/qizil),
 * lekin rang yolg'iz ma'no tashuvchi emas: raqam har doim bor, ton matni ekran o'quvchiga beriladi (sr-only).
 * Topshirmagan — "—" (sr-only: "topshirmagan"). Gorizontal skroll: o'ralgan blok `tabIndex=0` + nomlangan region (klaviatura bilan skrollash).
 * @param {{ summary: object }} props — GET /classes/<id>/summary/ javobi
 */
export default function ClassSummaryTable({ summary }) {
  const t = useT();
  const columns = summary.columns ?? [];
  const rows = summary.rows ?? [];
  const heading = summaryHeading(summary);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- skroll qilinadigan hudud klaviatura bilan fokuslanishi shart (axe: scrollable-region-focusable)
    <div className="csum__scroll" role="region" aria-label={t('classes.classSummary.table.regionAria', { title: heading })} tabIndex={0}>
      <table className="csum__table">
        <caption className="csum__caption">{heading}</caption>
        <thead>
          <tr>
            <th scope="col" className="csum__num">
              {t('classes.classSummary.table.colNo')}
            </th>
            <th scope="col" className="csum__name">
              {t('classes.classSummary.table.colName')}
            </th>
            {columns.map((col) => (
              <th key={col.test_id} scope="col" className="csum__score-head" title={col.title}>
                {columnHeading(col)}
              </th>
            ))}
            <th scope="col" className="csum__score-head">
              {t('classes.classSummary.table.colTotal')} ({formatPoints(summary.max_total)})
            </th>
            <th scope="col" className="csum__score-head">
              {t('classes.classSummary.table.colPercent')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const first = row.rank === 1;
            return (
              <tr key={row.student.id} className={first ? 'csum__row csum__row--first' : 'csum__row'}>
                <td className="csum__num">
                  {first && <FiAward aria-hidden="true" className="csum__award" />}
                  {row.rank}
                  {first && <span className="sr-only"> ({t('classes.classSummary.table.firstPlace')})</span>}
                </td>
                <th scope="row" className="csum__name">
                  {row.student.full_name}
                </th>
                {columns.map((col, i) => {
                  const score = row.scores?.[i];
                  if (score == null) {
                    return (
                      <td key={col.test_id} className="csum__score csum__score--none">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{t('classes.classSummary.table.notSubmitted')}</span>
                      </td>
                    );
                  }
                  const tone = scoreTone(cellPercent(score, col.max_points));
                  return (
                    <td key={col.test_id} className={`csum__score csum__score--${tone ?? 'neutral'}`}>
                      {formatPoints(score)}
                      {tone && <span className="sr-only"> ({t(`classes.classSummary.tone.${tone}`)})</span>}
                    </td>
                  );
                })}
                <td className="csum__score csum__total">{formatPoints(row.total)}</td>
                <td className="csum__score csum__percent">{row.percent}%</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="csum__efficiency">
            <th scope="row" colSpan={2} className="csum__name">
              {t('classes.classSummary.table.efficiency')}
            </th>
            {columns.map((col, i) => (
              <td key={col.test_id} className="csum__score">
                {summary.efficiency?.[i] ?? 0}%
              </td>
            ))}
            <td colSpan={2} className="csum__score" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
