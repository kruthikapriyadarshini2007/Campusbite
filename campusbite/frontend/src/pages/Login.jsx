import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { getCurrentSession, loginStudent } from "../services/authService.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const existingSession = getCurrentSession();
  const redirectTarget = location.state?.from || "/dashboard";
  const authNotice = location.state?.authNotice || "";

  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");

  if (existingSession?.token) {
    return <Navigate to={redirectTarget} replace />;
  }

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

    if (!form.email.trim()) {
      nextErrors.email = "College email is required.";
    } else if (!EMAIL_REGEX.test(form.email.trim())) {
      nextErrors.email = "Please enter a valid college email address.";
    }

    if (!form.password) {
      nextErrors.password = "Password is required.";
    }

    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError("");

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await loginStudent(form);
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setApiError(
        error.message || "Invalid credentials or server unavailable. Please try again."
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
              <span className="cb-eyebrow-pill">Student Sign In</span>
              <h1>Welcome back to CampusBite</h1>
              <p>
                Log in to access your personalized student dashboard, saved meal
                budget, timetable-based suggestions, and campus food favorites.
              </p>

              <ul className="cb-auth-perks">
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>Pick up right where you left off with saved cuisine filters</span>
                </li>
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>See meals that fit your next lecture break</span>
                </li>
                <li>
                  <span className="cb-perk-check" aria-hidden="true">✓</span>
                  <span>Track your CampusCravings votes and group meal plans</span>
                </li>
              </ul>
            </div>

            <p style={{ fontSize: "13px", color: "#94a3b8", marginTop: "28px" }}>
              Authenticated via CampusBite backend API.
            </p>
          </aside>

          <div className="cb-auth-card">
            <div className="cb-auth-card-head">
              <h2>Log in to your account</h2>
              <p>Use your registered college email and password.</p>
            </div>

            {authNotice && !apiError && (
              <div className="cb-demo-banner" role="status">
                {authNotice}
              </div>
            )}

            {apiError && (
              <div className="cb-alert cb-alert-error" role="alert">
                {apiError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="cb-form-group">
                <label className="cb-label" htmlFor="login-email">
                  College Email
                </label>
                <input
                  id="login-email"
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
                <label className="cb-label" htmlFor="login-password">
                  Password
                </label>
                <div className="cb-input-wrap">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className={`cb-input has-toggle${errors.password ? " is-invalid" : ""}`}
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={handleChange}
                    autoComplete="current-password"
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

              <div style={{ marginTop: "22px" }}>
                <button
                  type="submit"
                  className="cb-btn cb-btn-primary cb-btn-block"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <span className="cb-spinner" aria-hidden="true" />
                      Signing in...
                    </>
                  ) : (
                    "Log In"
                  )}
                </button>
              </div>
            </form>

            <p className="cb-auth-switch">
              New to CampusBite? <Link to="/signup">Create a student account</Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
