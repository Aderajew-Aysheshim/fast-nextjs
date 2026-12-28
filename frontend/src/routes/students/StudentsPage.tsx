import { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import type { CreateStudentInput, Student } from "../../../../shared/types/index";
import { ErrorBanner, LoadingState } from "../../components/Feedback";
import { ApiError } from "../../lib/api";
import { getErrorMessage } from "../../lib/errors";
import { useAuth } from "../../features/auth/useAuth";
import { StudentForm } from "../../features/students/components/StudentForm";
import { StudentTable } from "../../features/students/components/StudentTable";
import {
  useCreateStudent,
  useDeleteStudent,
  useStudents,
  useUpdateStudent,
} from "../../features/students/hooks";
interface Notice {
  kind: "success" | "error";
  text: string;
}

export function StudentsPage() {
  const { search } = useSearch({ from: "/students" });
  const navigate = useNavigate();

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);

  const { user, isLoading: authLoading } = useAuth();
  const studentsQuery = useStudents(search);
  const createMutation = useCreateStudent();
  const updateMutation = useUpdateStudent();
  const deleteMutation = useDeleteStudent();

  const isBusy =
    createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const handleSearchChange = (value: string) => {
    void navigate({
      to: "/students",
      search: value ? { search: value } : {},
      replace: true,
    });
  };

  const handleCreate = (input: CreateStudentInput) => {
    setNotice(null);
    createMutation.mutate(input, {
      onSuccess: (created) => {
        setFormKey((key) => key + 1);
        setNotice({ kind: "success", text: `${created.name} was added.` });
      },
      onError: (error) => {
        setNotice({ kind: "error", text: getErrorMessage(error) });
      },
    });
  };

  const handleUpdate = (input: CreateStudentInput) => {
    if (!editingStudent) return;
    setNotice(null);
    updateMutation.mutate(
      { id: editingStudent.id, input },
      {
        onSuccess: (updated) => {
          setEditingStudent(null);
          setNotice({ kind: "success", text: `${updated.name}'s details were updated.` });
        },
        onError: (error) => {
          setNotice({ kind: "error", text: getErrorMessage(error) });
        },
      },
    );
  };

  const handleDelete = (student: Student) => {
    if (!window.confirm(`Delete ${student.name}?`)) return;
    setNotice(null);
    deleteMutation.mutate(student.id, {
      onSuccess: () => {
        if (editingStudent?.id === student.id) setEditingStudent(null);
        setNotice({ kind: "success", text: `${student.name} was removed.` });
      },
      onError: (error) => {
        setNotice({ kind: "error", text: getErrorMessage(error) });
      },
    });
  };

  const activeServerErrors = editingStudent
    ? updateMutation.isError && updateMutation.variables
      ? updateMutation.error instanceof ApiError
        ? updateMutation.error.errors
        : undefined
      : undefined
    : createMutation.isError && createMutation.error instanceof ApiError
      ? createMutation.error.errors
      : undefined;

  const toInitial = (student: Student): CreateStudentInput => ({
    name: student.name,
    email: student.email,
    age: student.age,
    major: student.major,
  });

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Feature Module</span>
          <h1>Students</h1>
          <p className="muted">
            Full CRUD backed by TanStack Query mutations and shared TypeScript types.
          </p>
        </div>
        <div className="search-box">
          <input
            type="search"
            aria-label="Search students"
            placeholder="Search name, email or major..."
            value={search ?? ""}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => handleSearchChange("")}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`alert ${notice.kind === "success" ? "alert-success" : "alert-error"}`}
          role="status"
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {!authLoading && !user ? (
        <section className="card form-card">
          <div className="section-heading compact">
            <h2>Sign in to manage students</h2>
            <p className="muted">
              Anyone can read this list. Creating, editing, and deleting require a signed-in session
              (protected by <code>requireAuth</code>).
            </p>
          </div>
          <div className="form-actions">
            <Link to="/login" search={{ redirect: "/students" }} className="btn btn-primary">
              Sign in
            </Link>
            <Link to="/register" search={{ redirect: "/students" }} className="btn btn-secondary">
              Create free account
            </Link>
          </div>
        </section>
      ) : (
        <section className="card form-card">
          <div className="section-heading compact">
            <h2>{editingStudent ? `Edit student #${editingStudent.id}` : "Add a student"}</h2>
            <p className="muted">
              {editingStudent
                ? "Update the fields below and save your changes."
                : "Validated on both the client and the server with Zod."}
            </p>
          </div>
          <StudentForm
            key={editingStudent ? `edit-${editingStudent.id}` : `create-${formKey}`}
            initialValues={editingStudent ? toInitial(editingStudent) : undefined}
            submitLabel={editingStudent ? "Save changes" : "Create student"}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
            serverErrors={activeServerErrors}
            onSubmit={editingStudent ? handleUpdate : handleCreate}
            onCancel={editingStudent ? () => setEditingStudent(null) : undefined}
          />
        </section>
      )}

      <section className="card list-card">
        <div className="section-heading compact list-header">
          <h2>All students</h2>
          {studentsQuery.data && (
            <span className="muted">
              Showing {studentsQuery.data.length} {studentsQuery.data.length === 1 ? "student" : "students"}
            </span>
          )}
        </div>

        {studentsQuery.isLoading ? (
          <LoadingState label="Loading students..." />
        ) : studentsQuery.isError ? (
          <ErrorBanner
            message={getErrorMessage(studentsQuery.error)}
            onRetry={() => void studentsQuery.refetch()}
          />
        ) : (
          <StudentTable
            students={studentsQuery.data ?? []}
            onEdit={(student) => setEditingStudent(student)}
            onDelete={handleDelete}
            deletingId={deleteMutation.isPending ? deleteMutation.variables : undefined}
            disableActions={isBusy}
            readOnly={!user}
          />
        )}
      </section>
    </div>
  );
}
