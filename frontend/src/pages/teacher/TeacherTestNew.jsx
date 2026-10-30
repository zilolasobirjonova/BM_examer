import { FiUpload } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/common';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import TestForm from './TestForm';
import '../admin/Admin.css';
import './Teacher.css';

export default function TeacherTestNew() {
  const t = useT();
  useDocumentTitle(t('teacher.newTest.title'));
  const navigate = useNavigate();
  return (
    <div className="admin-page">
      <PageHeader
        title={t('teacher.newTest.title')}
        back={{ to: '/teacher/tests', label: t('teacher.newTest.back') }}
        description={t('teacher.newTest.desc')}
      />
      <p className="form-note-box" role="note">
        <FiUpload aria-hidden="true" />
        <span>{t('teacher.newTest.importHint')}</span>
      </p>
      <TestForm onSaved={(test) => navigate(`/teacher/tests/${test.id}`)} />
    </div>
  );
}
