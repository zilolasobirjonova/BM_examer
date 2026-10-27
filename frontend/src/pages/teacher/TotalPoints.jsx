import { listTestQuestions } from '../../api/tests';
import { useT } from '../../i18n';
import useAsync from '../../hooks/useAsync';
import { fetchAll } from '../../utils/fetchAll';
import { formatPoints, sumPoints } from '../../utils/formatScore';

/**
 * "Jami ball": testdagi barcha savollar ballari yig'indisi. Backend ro'yxatda jami ball bermaydi, shuning uchun
 * savollar (filtrsiz) olinib mijozda yig'iladi — yuzliklarga o'tkazib (`sumPoints`), float xatosi bo'lmaydi.
 * `version` o'zgarsa (savol qo'shildi/tahrirlandi) qayta hisoblanadi. Xatoda jim (asosiy ro'yxat o'z xatosini ko'rsatadi).
 */
export default function TotalPoints({ testId, version = 0, known }) {
  const t = useT();
  // `known` — chaqiruvchida allaqachon BUTUN ro'yxat bor (filtrsiz, bitta sahifaga sig'gan): qo'shimcha so'rov yuborilmaydi.
  const { data } = useAsync(
    (signal) => (known ? Promise.resolve(known) : fetchAll((page, page_size) => listTestQuestions(testId, { page, page_size }, { signal }))),
    `total-points:${testId}:${version}:${known ? known.map((q) => q.points).join(',') : 'remote'}`,
  );
  if (!data) return null;
  return (
    <p className="total-points" data-testid="total-points">
      {t('teacher.totalPoints.label')} <strong>{formatPoints(sumPoints(data.map((q) => q.points)))}</strong>
    </p>
  );
}
