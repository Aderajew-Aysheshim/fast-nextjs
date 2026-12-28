import { Link } from "@tanstack/react-router";
import type { Student } from "../../../../../shared/types/index";

interface StudentTableProps {
  students: Student[];
  onEdit: (student: Student) => void;
  onDelete: (student: Student) => void;
  deletingId?: number;
  disableActions: boolean;
  readOnly?: boolean;
}

export function StudentTable({
  students,
  onEdit,
  onDelete,
  deletingId,
  disableActions,
  readOnly = false,
}: StudentTableProps) {
  if (students.length === 0) {
    return (
      <div className="empty-state">
        <h3>No students found</h3>
        <p>Try adjusting your search or add a new student using the form.</p>
      </div>
    );
  }

  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Email</th>
            <th>Age</th>
            <th>Major</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <td className="muted">#{student.id}</td>
              <td className="strong">{student.name}</td>
              <td>{student.email}</td>
              <td>{student.age}</td>
              <td>
                <span className="badge">{student.major}</span>
              </td>
              <td className="actions-col">
                <div className="row-actions">
                  <Link
                    to="/students/$studentId"
                    params={{ studentId: String(student.id) }}
                    className="btn btn-sm btn-secondary"
                  >
                    View
                  </Link>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => onEdit(student)}
                        disabled={disableActions}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => onDelete(student)}
                        disabled={disableActions || deletingId === student.id}
                      >
                        {deletingId === student.id ? "Deleting..." : "Delete"}
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
