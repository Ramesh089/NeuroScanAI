import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Workspace from "./layouts/Workspace";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Analyze = lazy(() => import("./pages/Analyze"));
const Model = lazy(() => import("./pages/Model"));

export default function App() {
  return (
    <Suspense fallback={<div className="analysis-loading" role="status"><span />Loading workspace…</div>}>
      <Routes>
        <Route element={<Workspace />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analyze" element={<Analyze />} />
          <Route path="/model" element={<Model />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
