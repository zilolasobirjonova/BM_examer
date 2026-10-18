import { Link } from 'react-router-dom';
import { FiPlus } from 'react-icons/fi';
import DashboardPlaceholder from '../DashboardPlaceholder';

export default function TeacherDashboard() {
  return (
    <DashboardPlaceholder
      title="O'qituvchi paneli"
      stage="Bosqich 5b"
      description="Statistika, savol banki, natijalar va eksport."
      actions={
        <Link to="/teacher/tests/new" className="btn btn--primary btn--md">
          <FiPlus aria-hidden="true" />
          <span className="btn__label">Yangi test</span>
        </Link>
      }
    />
  );
}
