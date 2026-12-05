
import { useState, type FormEvent } from "react";
import { ShieldCheck, Lock, User, Eye, EyeOff } from "lucide-react";
import { API_BASE_URL, type LoginResponse } from "../lib/api";

type LoginProps = {
  onLogin: (data: LoginResponse) => void;
  sessionNotice?: string;
};

function Login({ onLogin, sessionNotice }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Login failed. Please check your credentials."
        );
      }

      onLogin(data as LoginResponse);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to connect to the server.";
      if (msg === "Failed to fetch") {
        setError(
          `Unable to reach the NerveNet backend at ${API_BASE_URL}. Make sure the FastAPI server (uvicorn) is running and check ${API_BASE_URL}/health.`
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#292B2D] flex items-center justify-center p-5 text-[#F3F1ED]">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#713A30]/80 border border-[#8B493B] flex items-center justify-center shadow-xl">
            <ShieldCheck size={34} className="text-[#E0B2A7]" />
          </div>

          <h1 className="text-3xl font-bold mt-5">
            NerveNet
          </h1>

          <p className="text-xs uppercase tracking-[0.2em] text-gray-400 mt-2">
            Autonomous IT Operations
          </p>
        </div>

        <div className="bg-[#202224] border border-white/10 rounded-2xl p-7 shadow-2xl">
          <h2 className="text-xl font-semibold text-white">
            Administrator Login
          </h2>

          <p className="text-sm text-gray-400 mt-2 mb-7">
            Sign in to access your operations workspace.
          </p>

          {sessionNotice && !error && (
            <div className="mb-5 text-sm text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3">
              {sessionNotice}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">

            <div>
              <label className="text-sm text-gray-300 block mb-2">
                Username
              </label>

              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 focus-within:border-[#8B493B]">
                <User size={18} className="text-[#C28A7C]" />

                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter administrator username"
                  autoComplete="username"
                  className="w-full bg-transparent outline-none text-white placeholder:text-gray-500 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-sm text-gray-300 block mb-2">
                Password
              </label>

              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 focus-within:border-[#8B493B]">
                <Lock size={18} className="text-[#C28A7C]" />

                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full bg-transparent outline-none text-white placeholder:text-gray-500 text-sm"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-gray-400 hover:text-white"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#713A30] hover:bg-[#8B493B] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold transition"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>

          </form>

          <p className="text-xs text-gray-500 text-center mt-6">
            Restricted access · Authorized administrators only
          </p>
        </div>

        <p className="text-center text-xs text-gray-500 mt-6">
          NerveNet © 2026
        </p>

      </div>
    </div>
  );
}

export default Login;
