import { useState } from "react";
import type { FormEvent } from "react";
import type { ApiFieldError, CreateStudentInput } from "../../../../../shared/types/index";

export interface StudentFormValues {
  name: string;
  email: string;
  age: string;
  major: string;
}

interface StudentFormProps {
  initialValues?: CreateStudentInput;
  submitLabel: string;
  isSubmitting: boolean;
  serverErrors?: ApiFieldError[];
  onSubmit: (input: CreateStudentInput) => void;
  onCancel?: () => void;
}

const toValues = (initial?: CreateStudentInput): StudentFormValues => ({
  name: initial?.name ?? "",
  email: initial?.email ?? "",
  age: initial?.age !== undefined ? String(initial.age) : "",
  major: initial?.major ?? "",
});

export function StudentForm({
  initialValues,
  submitLabel,
  isSubmitting,
  serverErrors,
  onSubmit,
  onCancel,
}: StudentFormProps) {
  const [values, setValues] = useState<StudentFormValues>(() => toValues(initialValues));
  const [localErrors, setLocalErrors] = useState<Partial<Record<keyof StudentFormValues, string>>>({});

  const fieldError = (field: keyof StudentFormValues): string | undefined => {
    return (
      localErrors[field] ??
      serverErrors?.find((err) => err.field === field)?.message
    );
  };

  const updateField = (field: keyof StudentFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setLocalErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Partial<Record<keyof StudentFormValues, string>> = {};
    const name = values.name.trim();
    const email = values.email.trim();
    const major = values.major.trim();
    const age = Number(values.age);

    if (name.length < 2) errors.name = "Name must be at least 2 characters";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address";
    if (!values.age.trim() || !Number.isInteger(age) || age < 1 || age > 120) {
      errors.age = "Age must be a whole number between 1 and 120";
    }
    if (major.length < 2) errors.major = "Major must be at least 2 characters";

    setLocalErrors(errors);
    if (Object.keys(errors).length > 0) return;

    onSubmit({ name, email, age, major });
  };

  return (
    <form className="student-form" onSubmit={handleSubmit} noValidate>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="student-name">Full name</label>
          <input
            id="student-name"
            type="text"
            placeholder="Jane Doe"
            value={values.name}
            onChange={(e) => updateField("name", e.target.value)}
            disabled={isSubmitting}
          />
          {fieldError("name") && <span className="field-error">{fieldError("name")}</span>}
        </div>

        <div className="field">
          <label htmlFor="student-email">Email</label>
          <input
            id="student-email"
            type="email"
            placeholder="jane@example.com"
            value={values.email}
            onChange={(e) => updateField("email", e.target.value)}
            disabled={isSubmitting}
          />
          {fieldError("email") && <span className="field-error">{fieldError("email")}</span>}
        </div>

        <div className="field">
          <label htmlFor="student-age">Age</label>
          <input
            id="student-age"
            type="number"
            min={1}
            max={120}
            placeholder="20"
            value={values.age}
            onChange={(e) => updateField("age", e.target.value)}
            disabled={isSubmitting}
          />
          {fieldError("age") && <span className="field-error">{fieldError("age")}</span>}
        </div>

        <div className="field">
          <label htmlFor="student-major">Major</label>
          <input
            id="student-major"
            type="text"
            placeholder="Computer Science"
            value={values.major}
            onChange={(e) => updateField("major", e.target.value)}
            disabled={isSubmitting}
          />
          {fieldError("major") && <span className="field-error">{fieldError("major")}</span>}
        </div>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
