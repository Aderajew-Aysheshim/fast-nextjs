import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import type { CreateStudentInput } from "../../../../shared/types/index";
import { ErrorBanner, LoadingState } from "../../components/Feedback";
import { getErrorMessage } from "../../lib/errors";
import { useAuth } from "../../features/auth/useAuth";
import { StudentForm } from "../../features/students/components/StudentForm";
import { useStudent, useUpdateStudent } from "../../features/students/hooks";
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function StudentDetailPage() {
  const { studentId } = useParams({ from: "/students/$studentId" });
  const navigate = useNavigate();
  const id = Number(studentId);
  const isValidId = Number.isInteger(id) && id > 0;

  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const studentQuery = useStudent(id);
  const updateMutation = useUpdateStudent();

  if (!isValidId) {
    return (
      <div className="page-stack">
        <Link to="/students" className="btn btn-ghost back-link">
          &larr; Back to students
        </Link>
        <ErrorBanner message={`"${studentId}" is not a valid student ID.`} />
      </div>
    );
  }

  const handleUpdate = (input: CreateStudentInput) => {
    updateMutation.mutate(
      { id, input },
      {
        onSuccess: () => setIsEditing(false),
      },
    );
  };

  const student = studentQuery.data;

  return (
    <div className="page-stack">
      <Link to="/students" className="btn btn-ghost back-link">
        &larr; Back to students
      </Link>

      {studentQuery.isLoading ? (
        <div className="card">
          <LoadingState label="Loading student..." />
        </div>
      ) : studentQuery.isError || !student ? (
        <ErrorBanner
          message={studentQuery.error ? getErrorMessage(studentQuery.error) : "Student not found"}
          onRetry={() => void studentQuery.refetch()}
        />
      ) : isEditing ? (
        <section className="card form-card">
          <div className="section-heading compact">
            <h2>Edit {student.name}</h2>
            <p className="muted">Changes are saved via PATCH /api/students/{student.id}.</p>
          </div>
          {updateMutation.isError && (
            <ErrorBanner message={getErrorMessage(updateMutation.error)} />
          )}
          <StudentForm
            key={student.updatedAt}
            initialValues={{
              name: student.name,
              email: student.email,
              age: student.age,
              major: student.major,
            }}
            submitLabel="Save changes"
            isSubmitting={updateMutation.isPending}
            onSubmit={handleUpdate}
            onCancel={() => {
              updateMutation.reset();
              setIsEditing(false);
            }}
          />
        </section>
      ) : (
        <section className="card detail-card">
          <div className="detail-header">
            <div className="avatar" aria-hidden="true">
              {student.name
                .split(" ")
                .map((part) => part[0])
                .slice(0, 2)
                .join("")}
            </div>
            <div>
              <span className="eyebrow">Student #{student.id}</span>
              <h1>{student.name}</h1>
              <p className="muted">{student.email}</p>
            </div>
          </div>

          <dl className="detail-grid">
            <div>
              <dt>Age</dt>
              <dd>{student.age}</dd>
            </div>
            <div>
              <dt>Major</dt>
              <dd>{student.major}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{dateFormatter.format(new Date(student.createdAt))}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{dateFormatter.format(new Date(student.updatedAt))}</dd>
            </div>
          </dl>

          <div className="form-actions">
            {user ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  updateMutation.reset();
                  setIsEditing(true);
                }}
              >
                Edit student
              </button>
            ) : (
              <Link
                to="/login"
                search={{ redirect: `/students/${student.id}` }}
                className="btn btn-primary"
              >
                Sign in to edit
              </Link>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void navigate({ to: "/students" })}
            >
              View all students
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
