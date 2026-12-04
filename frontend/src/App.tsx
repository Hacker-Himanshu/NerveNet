import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";

import {
  LayoutDashboard,
  AlertTriangle,
  ShieldCheck,
  Bell,
  BookOpen,
  Network,
  History as HistoryIcon,
  Activity,
  Menu,
  X,
  ChevronRight,
  Command,
  Settings,
} from "lucide-react";

import NetworkTopology from "./components/NetworkTopology";
import Incidents from "./components/Incidents";
import Approvals from "./components/Approvals";
import Runbooks from "./components/Runbooks";
import History from "./components/History";
import SpotlightCard from "./components/SpotlightCard";
import AnimatedContent from "./components/AnimatedContent";
import CountUp from "./components/CountUp";

type Page =
  | "Overview"
  | "Incidents"
  | "Approvals"
  | "Runbooks"
  | "Network Lab"
  | "History";

const navigation = [
  { name: "Overview", icon: LayoutDashboard, number: "01" },
  { name: "Incidents", icon: AlertTriangle, number: "02" },
  { name: "Approvals", icon: ShieldCheck, number: "03" },
  { name: "Runbooks", icon: BookOpen, number: "04" },
  { name: "Network Lab", icon: Network, number: "05" },
  { name: "History", icon: HistoryIcon, number: "06" },
] as const;

// Temporary demonstration approval data.
// This will later be replaced with FastAPI data.
const pendingApprovalAlerts = [
  {
    id: "APR-001",
    incident: "INC-1042",
    title: "Core switch uplink unreachable",
    severity: "Medium",
    assignedRole: "Network Operator",
  },
  {
    id: "APR-002",
    incident: "INC-1041",
    title: "VPN tunnel service failure",
    severity: "Critical",
    assignedRole: "Senior Network Engineer",
  },
  {
    id: "APR-003",
    incident: "INC-1038",
    title: "Endpoint connectivity issue",
    severity: "Low",
    assignedRole: "Network Administrator",
  },
];

// Temporary demonstration incident data for Overview.
const recentIncidents = [
  {
    id: "INC-1042",
    title: "Core switch uplink unreachable",
    device: "lab-sw-01",
    severity: "High",
    status: "Waiting for approval",
    type: "Critical",
  },
  {
    id: "INC-1041",
    title: "VPN tunnel health check failed",
    device: "lab-rtr-02",
    severity: "Critical",
    status: "Investigating",
    type: "Critical",
  },
  {
    id: "INC-1039",
    title: "Packet loss detected on test endpoint",
    device: "lab-host-02",
    severity: "Medium",
    status: "Resolved",
    type: "Non-Critical",
  },
];

function App() {
  const [activePage, setActivePage] = useState<Page>("Overview");
  const [paused, setPaused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Pending approval popup state
  const [showPendingAlert, setShowPendingAlert] = useState(true);

  // Stores the approval selected from the notification popup
  const [selectedApprovalId, setSelectedApprovalId] =
    useState<string | null>(null);

  const handleNavigation = (page: Page) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  // Navigate to Approvals and pass the selected approval ID
  const openPendingApprovals = (approvalId?: string) => {
    setSelectedApprovalId(approvalId ?? null);
    setShowPendingAlert(false);
    handleNavigation("Approvals");
  };

  // Sidebar content
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full min-h-0">

      {/* BRAND */}
      <div className="px-5 pt-6 pb-7 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="relative w-12 h-12 shrink-0 rounded-2xl bg-[#713A30]/80 border border-[#8B493B] flex items-center justify-center shadow-lg shadow-black/20"
          >
            <span className="text-2xl font-black text-white">N</span>
            <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#858987] border-[3px] border-[#202224]" />
          </motion.div>

          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-wide text-white">
              NerveNet
            </h1>
            <p className="text-[10px] uppercase tracking-[0.18em] text-gray-400 mt-1">
              Autonomous IT Operations
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.035] border border-white/[0.06]">
          <Command size={14} className="text-[#C28A7C]" />
          <span className="text-xs text-gray-300">
            Operations Workspace
          </span>
          <span className="ml-auto text-[10px] text-gray-500">
            DEMO
          </span>
        </div>
      </div>

      {/* NAVIGATION */}
      <nav className="flex-1 px-3 py-6 space-y-2 overflow-y-auto">
        <div className="flex items-center justify-between px-3 mb-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-semibold">
            Workspace
          </p>
          <span className="text-[10px] text-gray-600">
            06 PAGES
          </span>
        </div>

        {navigation.map((item) => {
          const isActive = activePage === item.name;
          const Icon = item.icon;

          return (
            <motion.button
              type="button"
              key={item.name}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleNavigation(item.name)}
              aria-current={isActive ? "page" : undefined}
              className={`glass-nav-item relative w-full flex items-center gap-3 px-3.5 py-3.5 rounded-xl text-sm overflow-hidden transition-colors ${
                isActive
                  ? "glass-nav-active text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-navigation"
                  className="absolute inset-0 rounded-xl bg-[#713A30]/30"
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 32,
                  }}
                />
              )}

              <Icon
                size={19}
                strokeWidth={isActive ? 2.1 : 1.7}
                className={`relative z-10 shrink-0 ${
                  isActive ? "text-[#C28A7C]" : ""
                }`}
              />

              <span className="relative z-10 font-medium flex-1 text-left">
                {item.name}
              </span>

              <span
                className={`relative z-10 text-[10px] ${
                  isActive ? "text-[#C28A7C]" : "text-gray-600"
                }`}
              >
                {item.number}
              </span>

              {isActive && (
                <motion.span
                  layoutId="active-navigation-dot"
                  className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#C28A7C]"
                />
              )}
            </motion.button>
          );
        })}

        <div className="pt-5 mt-5 border-t border-white/[0.07]">
          <p className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-semibold px-3 mb-3">
            Environment
          </p>

          <div className="px-3 py-3 flex items-center gap-3 text-gray-400">
            <Settings size={17} />
            <span className="text-sm">Demo Configuration</span>
          </div>
        </div>
      </nav>

      {/* SYSTEM STATUS */}
      <div className="p-4 border-t border-white/[0.08]">
        <div className="rounded-xl p-4 bg-white/[0.045] border border-white/[0.08] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-[#C28A7C]" />
              <span className="text-sm font-semibold text-white">
                System Online
              </span>
            </div>

            <span className="w-2 h-2 rounded-full bg-[#858987]" />
          </div>

          <p className="text-xs text-gray-400 mt-2">
            Demo environment active
          </p>

          <div className="h-1 rounded-full bg-white/10 mt-4 overflow-hidden">
            <div className="h-full w-full rounded-full bg-[#713A30]" />
          </div>
        </div>

        <div className="flex justify-between items-center mt-5 px-1">
          <p className="text-[10px] text-gray-500">
            NerveNet © 2026
          </p>
          <span className="text-[10px] text-gray-600">
            v1.0.0
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#292B2D] text-[#F3F1ED] flex relative">

      {/* PENDING APPROVAL NOTIFICATION */}
      <AnimatePresence>
        {showPendingAlert && pendingApprovalAlerts.length > 0 && (
          <motion.div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ opacity: 0, y: 25, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 25, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-lg rounded-2xl bg-[#292B2D] border border-[#8B493B]/50 shadow-2xl overflow-hidden"
            >

              {/* POPUP HEADER */}
              <div className="p-5 sm:p-6 border-b border-white/10">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 shrink-0 rounded-xl bg-[#713A30]/30 border border-[#8B493B]/40 flex items-center justify-center">
                    <Bell size={23} className="text-[#E0B2A7]" />
                  </div>

                  <div className="flex-1">
                    <p className="text-xs uppercase tracking-widest text-[#C28A7C] font-semibold">
                      NerveNet Notification
                    </p>

                    <h2 className="text-xl font-bold text-white mt-1">
                      Pending Approval Requests
                    </h2>

                    <p className="text-sm text-gray-400 mt-2">
                      You have{" "}
                      <span className="text-[#E0B2A7] font-bold">
                        {pendingApprovalAlerts.length}
                      </span>{" "}
                      requests waiting for your attention.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPendingAlert(false)}
                    aria-label="Close notification"
                    className="text-gray-400 hover:text-white"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* PENDING REQUESTS */}
              <div className="p-5 space-y-3 max-h-[45vh] overflow-y-auto">
                {pendingApprovalAlerts.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => openPendingApprovals(item.id)}
                    className="w-full text-left p-4 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] hover:border-[#8B493B]/50 transition"
                  >
                    <div className="flex justify-between items-center gap-3">
                      <span className="text-xs text-gray-400">
                        {item.id} · {item.incident}
                      </span>

                      <span className="text-[10px] uppercase tracking-wide text-[#E0B2A7] bg-[#713A30]/30 border border-[#8B493B]/40 px-2 py-1 rounded-full">
                        {item.severity}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-white mt-2">
                      {item.title}
                    </h3>

                    <p className="text-xs text-gray-400 mt-2">
                      Assigned to: {item.assignedRole}
                    </p>
                  </button>
                ))}
              </div>

              {/* POPUP ACTIONS */}
              <div className="p-5 border-t border-white/10 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setShowPendingAlert(false)}
                  className="flex-1 px-4 py-3 rounded-xl bg-white/[0.06] border border-white/10 text-gray-300 hover:bg-white/[0.12] transition"
                >
                  Remind Me Later
                </button>

                <button
                  type="button"
                  onClick={() => openPendingApprovals()}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#713A30] border border-[#8B493B] text-white font-semibold hover:bg-[#8B493B] transition"
                >
                  View Pending Approvals
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex w-[278px] shrink-0 p-3">
        <div className="glass-sidebar rounded-2xl w-full h-[calc(100vh-24px)] sticky top-3 flex flex-col overflow-hidden">
          {renderSidebarContent()}
        </div>
      </aside>

      {/* MOBILE SIDEBAR */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-[#202224]/80 backdrop-blur-md md:hidden"
            />

            <motion.aside
              initial={{ x: "-100%", opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0.8 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 30,
              }}
              className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] glass-sidebar rounded-r-2xl flex flex-col md:hidden"
            >
              <div className="absolute top-5 right-4 z-20">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-xl bg-white/[0.07] border border-white/10 text-white hover:bg-white/[0.14] flex items-center justify-center transition"
                >
                  <X size={18} />
                </button>
              </div>

              {renderSidebarContent()}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-w-0 min-h-screen overflow-y-auto">

        {/* HEADER */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 lg:px-8 pt-3">
          <div className="glass-header rounded-2xl min-h-[76px] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden w-10 h-10 shrink-0 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center hover:bg-white/[0.12] transition"
              >
                <Menu size={21} />
              </button>

              <div className="min-w-0">
                <p className="text-[11px] text-gray-400 truncate">
                  NerveNet / Workspace / {activePage}
                </p>

                <h2 className="text-lg sm:text-xl font-semibold mt-1 truncate">
                  {activePage}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:flex items-center gap-2 text-xs text-gray-300 bg-white/[0.04] border border-white/[0.08] rounded-full px-3 py-2">
                <span className="w-2 h-2 rounded-full bg-[#858987]" />
                Demo mode
              </div>

              <div className="w-10 h-10 rounded-xl bg-[#713A30]/80 border border-[#8B493B] flex items-center justify-center font-bold text-sm shadow-lg shadow-black/10">
                NN
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <div className="p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{
                duration: 0.25,
                ease: "easeInOut",
              }}
            >
              <AnimatedContent
                trigger="mount"
                distance={25}
                direction="vertical"
                duration={0.6}
                ease="power3.out"
                initialOpacity={0}
                animateOpacity={true}
                scale={0.99}
                blur={0}
                once={true}
              >

                {/* OVERVIEW */}
                {activePage === "Overview" && (
                  <div className="space-y-6 sm:space-y-8">

                    {/* PAGE HEADER */}
                    <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
                          Command Center
                        </p>

                        <h1 className="text-2xl sm:text-3xl font-bold">
                          Operations Overview
                        </h1>

                        <p className="text-sm sm:text-base text-gray-300 mt-2">
                          Monitor incidents, network health and automated operations.
                        </p>
                      </div>

                      <Button
                        onClick={() => setPaused((previous) => !previous)}
                        className={`w-full sm:w-fit border border-white/10 ${
                          paused
                            ? "bg-[#858987]/30 hover:bg-[#858987]/40"
                            : "bg-[#713A30]/80 hover:bg-[#713A30]"
                        } text-white backdrop-blur-lg`}
                      >
                        {paused ? "Resume Automation" : "Pause Automation"}
                      </Button>
                    </section>

                    {/* AUTOMATION STATUS */}
                    <section className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-white">
                      <div>
                        <p className="text-xs font-semibold tracking-[0.18em] text-gray-400">
                          AUTONOMOUS OPERATIONS
                        </p>

                        <h2 className="text-xl sm:text-2xl font-bold mt-2">
                          {paused ? "Automation Paused" : "Monitoring Active"}
                        </h2>

                        <p className="text-sm text-gray-300 mt-2">
                          {paused
                            ? "Automated actions are paused in this demo."
                            : "NerveNet is monitoring simulated infrastructure events."}
                        </p>
                      </div>

                      <div className="w-14 h-14 rounded-2xl bg-[#713A30]/25 border border-[#8B493B]/30 flex items-center justify-center text-3xl text-[#C28A7C]">
                        {paused ? "Ⅱ" : "◉"}
                      </div>
                    </section>

                    {/* UPDATED STATISTICS */}
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 sm:gap-5">
                      {[
                        {
                          title: "Total Incidents",
                          value: recentIncidents.length,
                          detail: "Detected incidents",
                          icon: AlertTriangle,
                        },
                        {
                          title: "Critical Incidents",
                          value: recentIncidents.filter(
                            (item) => item.type === "Critical"
                          ).length,
                          detail: "Human approval required",
                          icon: Activity,
                        },
                        {
                          title: "Non-Critical",
                          value: recentIncidents.filter(
                            (item) => item.type === "Non-Critical"
                          ).length,
                          detail: "Safe runbook eligible",
                          icon: ShieldCheck,
                        },
                        {
                          title: "Pending Approvals",
                          value: pendingApprovalAlerts.length,
                          detail: "Awaiting human review",
                          icon: Bell,
                        },
                        {
                          title: "Active Runbooks",
                          value: 4,
                          detail: "Available workflows",
                          icon: BookOpen,
                        },
                      ].map((stat) => {
                        const Icon = stat.icon;

                        return (
                          <SpotlightCard
                            key={stat.title}
                            className="glass-card text-white rounded-2xl p-5 transition-transform duration-300 hover:-translate-y-1"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <p className="text-sm font-medium text-gray-300">
                                {stat.title}
                              </p>

                              <div className="w-9 h-9 rounded-xl bg-[#713A30]/25 border border-[#8B493B]/25 flex items-center justify-center text-[#C28A7C]">
                                <Icon size={19} strokeWidth={1.8} />
                              </div>
                            </div>

                            <CountUp
                              to={stat.value}
                              prefix={stat.value < 10 ? "0" : ""}
                              duration={1.5}
                              easing="easeOut"
                              trigger="view"
                              className="block text-3xl font-bold mt-4"
                            />

                            <p className="text-xs mt-2 text-gray-400">
                              {stat.detail}
                            </p>
                          </SpotlightCard>
                        );
                      })}
                    </section>

                    {/* RECENT INCIDENTS */}
                    <section className="glass-card rounded-2xl p-5 sm:p-6 text-white">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                        <div>
                          <h2 className="text-lg font-bold">
                            Recent Incidents
                          </h2>

                          <p className="text-sm text-gray-400 mt-1">
                            Latest simulated infrastructure events
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleNavigation("Incidents")}
                          className="text-sm font-semibold text-[#C28A7C] hover:text-white transition self-start inline-flex items-center gap-1"
                        >
                          View all
                          <ChevronRight size={16} />
                        </button>
                      </div>

                      <div className="space-y-3">
                        {recentIncidents.map((incident) => (
                          <div
                            key={incident.id}
                            className="bg-white/[0.045] border border-white/[0.08] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.075] transition"
                          >
                            <div>
                              <p className="text-xs text-gray-400">
                                {incident.id} · {incident.device}
                              </p>

                              <h3 className="font-semibold mt-1">
                                {incident.title}
                              </h3>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-sm">
                              <span className="bg-[#713A30]/30 border border-[#8B493B]/35 text-[#E0B2A7] px-3 py-1 rounded-full text-xs font-semibold">
                                {incident.severity}
                              </span>

                              <span
                                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                  incident.type === "Critical"
                                    ? "bg-red-500/10 border-red-500/30 text-red-300"
                                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                                }`}
                              >
                                {incident.type}
                              </span>

                              <span className="text-gray-300">
                                {incident.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* SAFETY NOTICE */}
                    <section className="glass-card rounded-xl p-5">
                      <div className="flex gap-3">
                        <ShieldCheck
                          size={22}
                          className="shrink-0 text-[#C28A7C]"
                        />

                        <div>
                          <h3 className="font-semibold">
                            Controlled Automation
                          </h3>

                          <p className="text-sm text-gray-300 mt-1">
                            NerveNet uses predefined and validated runbook
                            actions. Critical incidents require human
                            approval. Non-critical incidents can use
                            automatic repair only through approved safe
                            runbooks. This dashboard currently displays
                            demonstration data only.
                          </p>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* INCIDENTS */}
                {activePage === "Incidents" && <Incidents />}

                {/* APPROVALS */}
                {activePage === "Approvals" && (
                  <Approvals selectedApprovalId={selectedApprovalId} />
                )}

                {/* RUNBOOKS */}
                {activePage === "Runbooks" && <Runbooks />}

                {/* NETWORK LAB */}
                {activePage === "Network Lab" && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-[#C28A7C] font-semibold mb-2">
                        Infrastructure
                      </p>

                      <h1 className="text-2xl font-bold">
                        Network Topology Lab
                      </h1>

                      <p className="text-gray-300 mt-2">
                        Explore simulated infrastructure and inspect device status.
                      </p>
                    </div>

                    <NetworkTopology />

                    <p className="text-xs text-gray-400">
                      Demonstration topology · Device states and network
                      connections are simulated.
                    </p>
                  </div>
                )}

                {/* HISTORY */}
                {activePage === "History" && <History />}

              </AnimatedContent>
            </motion.div>
          </AnimatePresence>

          {/* FOOTER */}
          <footer className="mt-10 pt-5 border-t border-white/10 flex flex-col sm:flex-row justify-between gap-2 text-xs text-gray-400">
            <p>NerveNet — Autonomous IT Incident Management</p>

            <p>
              Frontend demonstration · Not connected to live infrastructure
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;