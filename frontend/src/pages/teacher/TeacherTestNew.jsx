import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/common';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import TestForm from './TestForm';
import '../admin/Admin.css';
import './Teacher.css';

export default function TeacherTestNew() {
  useDocumentTitle('Yangi test');
  const navigate = useNavigate();
  return (
    <div className="admin-page">
      <PageHeader
        title="Yangi test"
        back={{ to: '/teacher/tests', label: 'Testlarim' }}
        description="Test yaratilgach u qoralama holatida bo'ladi: savollarni qo'shing va aktivlashtiring."
      />
      <TestForm onSaved={(test) => navigate(`/teacher/tests/${test.id}`)} />
    </div>
  );
}
