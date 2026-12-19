import { useState } from "react";
import { Link } from "react-router-dom";
import { signupStudent } from "../services/authService.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INITIAL_FORM = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  college: "",
  campus: ""
};

export default function Signup() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    if (apiError) setApiError("");
  }

  function validateForm() {
    const nextErrors = {};

    if (!form.name.trim()) {
      nextErrors.name = "Full name is required.";
    } else if (form.name.trim().length < 2) {
      nextErrors.name = "Please enter at least 2 characters.";
    }

    if (!form.email.trim()) {
      nextErrors.email = "College email is required.";
    } else if (!EMAIL_REGEX.test(form.email.trim())) {
      nextErrors.email = "Enter a valid email address (e.g. name@university.edu).";
    }

    if (!form.password) {
      nextErrors.password = "Password is required.";
    } else if (form.password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters long.";
    }

    if (!form.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!form.college.trim()) {
      nextErrors.college = "College or university name is required.";
    }

    if (!form.campus.trim()) {
      nextErrors.campus = "Campus location is required.";
    }

    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError("");
    setSuccessMessage("");

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await signupStudent(form);
      setSuccessMessage(
        response?.message ||
          "Account created successfully! You can now sign in with your college email."
      );
      setForm(INITIAL_FORM);
      setErrors({});
    } catch (error) {
      setApiError(
        error.message || "Could not complete registration. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="cb-auth-section">
      <div className="cb-container">
        <div className="cb-auth-layout">
          <aside className="cb-auth-aside">
            <div>
              <span className="cb-eyebrow-pill">Student Onboarding</span>
              <h1>Join your campus food community</h1>
              <p>
                Set up your CampusBite profile to discover cuisines around your
                campus, match meals to your budget, and request dishes you miss.
              </p>

              <ul className="cb-auth-perks">
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>Personalized food discovery within your usual meal budget</span>
                </li>
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>Timetable-friendly suggestions for busy lecture days</span>
                </li>
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>Vote on CampusCravings and join GroupBite meal plans</span>
                </li>
              </ul>
            </div>

            <p style={{ fontSize: "13px", color: "#94a3b8", marginTop: "28px" }}>
              CampusBite · Discover what your campus wants to eat.
            </p>
          </aside>

          <div className="cb-auth-card">
            <div className="cb-auth-card-head">
              <h2>Create student account</h2>
              <p>Enter your university details to get started with CampusBite.</p>
            </div>

            {apiError && (
              <div className="cb-alert cb-alert-error" role="alert">
                {apiError}
              </div>
            )}

            {successMessage && (
              <div className="cb-alert cb-alert-success" role="status">
                {successMessage}{" "}
                <Link to="/login" style={{ textDecoration: "underline", fontWeight: 800 }}>
                  Proceed to Login →
                </Link>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="cb-form-grid">
                <div className="cb-form-group cb-form-full">
                  <label className="cb-label" htmlFor="signup-name">
                    Full Name
                  </label>
                  <input
                    id="signup-name"
                    name="name"
                    type="text"
                    className={`cb-input${errors.name ? " is-invalid" : ""}`}
                    placeholder="e.g., Ananya Sharma"
                    value={form.name}
                    onChange={handleChange}
                    autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    required
                  />
                  {errors.name && <span className="cb-field-error">{errors.name}</span>}
                </div>

                <div className="cb-form-group cb-form-full">
                  <label className="cb-label" htmlFor="signup-email">
                    College Email
                  </label>
                  <input
                    id="signup-email"
                    name="email"
                    type="email"
                    className={`cb-input${errors.email ? " is-invalid" : ""}`}
                    placeholder="e.g., ananya@sru.edu.in"
                    value={form.email}
                    onChange={handleChange}
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    required
                  />
                  {errors.email && <span className="cb-field-error">{errors.email}</span>}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="signup-college">
                    College / University
                  </label>
                  <input
                    id="signup-college"
                    name="college"
                    type="text"
                    className={`cb-input${errors.college ? " is-invalid" : ""}`}
                    placeholder="e.g., SR University"
                    value={form.college}
                    onChange={handleChange}
                    autoComplete="organization"
                    aria-invalid={Boolean(errors.college)}
                    required
                  />
                  {errors.college && <span className="cb-field-error">{errors.college}</span>}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="signup-campus">
                    Campus Location
                  </label>
                  <input
                    id="signup-campus"
                    name="campus"
                    type="text"
                    className={`cb-input${errors.campus ? " is-invalid" : ""}`}
                    placeholder="e.g., Ananthasagar, Warangal"
                    value={form.campus}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.campus)}
                    required
                  />
                  {errors.campus && <span className="cb-field-error">{errors.campus}</span>}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="signup-password">
                    Password
                  </label>
                  <div className="cb-input-wrap">
                    <input
                      id="signup-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      className={`cb-input has-toggle${errors.password ? " is-invalid" : ""}`}
                      placeholder="At least 6 characters"
                      value={form.password}
                      onChange={handleChange}
                      autoComplete="new-password"
                      aria-invalid={Boolean(errors.password)}
                      required
                    />
                    <button
                      type="button"
                      className="cb-password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  {errors.password && <span className="cb-field-error">{errors.password}</span>}
                </div>

                <div className="cb-form-group">
                  <label className="cb-label" htmlFor="signup-confirm-password">
                    Confirm Password
                  </label>
                  <div className="cb-input-wrap">
                    <input
                      id="signup-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      className={`cb-input has-toggle${errors.confirmPassword ? " is-invalid" : ""}`}
                      placeholder="Re-enter password"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      autoComplete="new-password"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      required
                    />
                    <button
                      type="button"
                      className="cb-password-toggle"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirmPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <span className="cb-field-error">{errors.confirmPassword}</span>
                  )}
                </div>
              </div>

              <div style={{ marginTop: "22px" }}>
                <button
                  type="submit"
                  className="cb-btn cb-btn-primary cb-btn-block"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <span className="cb-spinner" aria-hidden="true" />
                      Creating account...
                    </>
                  ) : (
                    "Create CampusBite Account"
                  )}
                </button>
              </div>
            </form>

            <p className="cb-auth-switch">
              Already registered? <Link to="/login">Log in here</Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
