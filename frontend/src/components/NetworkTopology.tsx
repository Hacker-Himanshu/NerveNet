import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  BaseEdge,
  getBezierPath,
} from "@xyflow/react";

import type {
  Node,
  Edge,
  NodeProps,
  EdgeProps,
  NodeTypes,
  EdgeTypes,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";

import {
  Router,
  Network,
  ShieldCheck,
  Server,
  Wifi,
  Activity,
  X,
  AlertTriangle,
  CheckCircle2,
  Monitor,
  RefreshCw,
  Clock,
  Info,
} from "lucide-react";
import { apiRequest, formatBackendDate } from "../lib/api";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type DeviceStatus = "INCIDENT" | "AFFECTED" | "RESOLVED" | "ACTIVE" | "PAUSED";

type DeviceData = {
  label: string;
  type: string;
  subtitle: string;
  status: DeviceStatus;
  color: string;
  icon: string;
  activeIncidentCount: number;
  totalIncidentCount: number;
  latestIncidentId: string | null;
  latestIncidentStatus: string | null;
  latestSeverity: string | null;
  latestAlertType: string | null;
  lastSeen: string | null;
  telemetryAvailable: boolean;
  description: string;
};

type DeviceNodeType = Node<DeviceData, "device">;

type ApiTopologyDevice = {
  id: string;
  label: string;
  device_type: string;
  icon: string;
  status: "INCIDENT" | "AFFECTED" | "RESOLVED";
  telemetry_available: boolean;
  active_incident_count: number;
  total_incident_count: number;
  latest_incident_id: string | null;
  latest_incident_summary: string | null;
  latest_incident_status: string | null;
  latest_severity: string | null;
  latest_alert_type: string | null;
  last_seen: string | null;
};

type ApiTopologyResponse = {
  monitoring_mode: string;
  live_telemetry_connected: boolean;
  automation_paused: boolean;
  gateway: {
    id: string;
    label: string;
    device_type: string;
    icon: string;
    status: "ACTIVE" | "PAUSED";
  };
  devices: ApiTopologyDevice[];
  edges: Array<{
    id: string;
    source: string;
    target: string;
    status: string;
  }>;
  summary: {
    total_devices: number;
    incident_devices: number;
    affected_devices: number;
    resolved_devices: number;
  };
  unavailable_probes: string[];
};

type NetworkTopologyProps = {
  accessToken: string;
  onUnauthorized: () => void;
};

// --------------------------------------------------
// DEVICE ICONS & COLORS
// --------------------------------------------------

function renderDeviceIcon(
  icon: string,
  size: number,
  color: string,
  style?: CSSProperties
) {
  const props = { size, color, strokeWidth: 1.8, style };
  switch (icon) {
    case "router":
      return <Router {...props} />;
    case "switch":
      return <Network {...props} />;
    case "vpn":
      return <ShieldCheck {...props} />;
    case "server":
      return <Server {...props} />;
    case "endpoint":
      return <Wifi {...props} />;
    default:
      return <Monitor {...props} />;
  }
}

function getStatusColor(status: DeviceStatus): string {
  switch (status) {
    case "INCIDENT":
      return "#ff3d91";
    case "AFFECTED":
    case "PAUSED":
      return "#ffb547";
    case "RESOLVED":
    case "ACTIVE":
    default:
      return "#28e6c1";
  }
}

// --------------------------------------------------
// SQUARE DEVICE CARD
// --------------------------------------------------

function DeviceNode({ data, selected }: NodeProps<DeviceNodeType>) {
  const statusColor = data.color;

  const cardStyle: CSSProperties = {
    width: 185,
    minHeight: 162,
    boxSizing: "border-box",
    padding: 12,
    borderRadius: 12,
    border: `2px solid ${data.color}`,
    background: "rgba(7, 19, 31, 0.98)",
    boxShadow: selected
      ? `0 0 30px ${data.color}99, inset 0 0 20px ${data.color}20`
      : `0 0 18px ${data.color}55, inset 0 0 15px ${data.color}12`,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    color: "#f1f5f9",
    cursor: "pointer",
    transition: "box-shadow 0.2s ease",
  };

  return (
    <div style={cardStyle}>
      <Handle
        type="target"
        position={Position.Top}
        style={{
          width: 8,
          height: 8,
          background: data.color,
          border: "none",
        }}
      />

      {renderDeviceIcon(data.icon, 26, data.color, {
        filter: `drop-shadow(0 0 7px ${data.color})`,
      })}

      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          textAlign: "center",
          wordBreak: "break-word",
        }}
      >
        {data.label}
      </div>

      <div
        style={{
          fontSize: 9,
          letterSpacing: 1,
          color: "#94a3b8",
        }}
      >
        {data.type}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "4px 9px",
          borderRadius: 20,
          background: `${statusColor}18`,
          color: statusColor,
          fontSize: 9,
          fontWeight: 700,
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: statusColor,
            boxShadow: `0 0 7px ${statusColor}`,
          }}
        />
        {data.status}
      </div>

      <div
        style={{
          fontSize: 10,
          color: "#94a3b8",
          fontFamily: "monospace",
        }}
      >
        {data.subtitle}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{
          width: 8,
          height: 8,
          background: data.color,
          border: "none",
        }}
      />
    </div>
  );
}

// --------------------------------------------------
// ANIMATED CONNECTIONS
// --------------------------------------------------

function EnergyEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
}: EdgeProps) {
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const color = (style?.stroke as string) || "#28e6c1";

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: color,
          strokeWidth: 2,
          strokeDasharray: "7 6",
          filter: `drop-shadow(0 0 5px ${color})`,
        }}
      />

      <circle r="3" fill={color}>
        <animateMotion dur="3s" repeatCount="indefinite" path={path} />
      </circle>

      <circle r="2" fill="#ffffff">
        <animateMotion
          dur="3s"
          begin="1.5s"
          repeatCount="indefinite"
          path={path}
        />
      </circle>
    </>
  );
}

// --------------------------------------------------
// NODE AND EDGE REGISTRATION
// --------------------------------------------------

const nodeTypes: NodeTypes = {
  device: DeviceNode,
};

const edgeTypes: EdgeTypes = {
  energy: EnergyEdge,
};

// --------------------------------------------------
// METRIC & LEGEND COMPONENTS
// --------------------------------------------------

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div
      style={{
        padding: 11,
        borderRadius: 8,
        background: "#102235",
        border: "1px solid #203447",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          color: "#64748b",
          fontSize: 9,
          marginBottom: 8,
        }}
      >
        {icon}
        {label}
      </div>

      <div
        style={{
          color: "#e2e8f0",
          fontSize: 13,
          fontWeight: 700,
          wordBreak: "break-word",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        color: "#94a3b8",
        fontSize: 10,
        fontWeight: 700,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: color,
          boxShadow: `0 0 8px ${color}`,
        }}
      />
      {label}
    </div>
  );
}

// --------------------------------------------------
// MAIN NETWORK COMPONENT
// --------------------------------------------------

function NetworkTopologyContent({
  accessToken,
  onUnauthorized,
}: NetworkTopologyProps) {
  const [topology, setTopology] = useState<ApiTopologyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<DeviceNodeType | null>(
    null
  );

  const fetchTopology = useCallback(async () => {
    return apiRequest<ApiTopologyResponse>(
      "/network/topology",
      accessToken,
      {},
      onUnauthorized
    );
  }, [accessToken, onUnauthorized]);

  const loadTopology = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setTopology(await fetchTopology());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load network topology from NerveNet."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchTopology]);

  useEffect(() => {
    let active = true;
    fetchTopology()
      .then((data) => {
        if (!active) return;
        setTopology(data);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load network topology from NerveNet."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchTopology]);

  const { nodes, edges } = useMemo(() => {
    if (!topology) {
      return { nodes: [] as DeviceNodeType[], edges: [] as Edge[] };
    }

    const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(topology.devices.length || 1))));
    const horizontalSpacing = 240;
    const verticalSpacing = 220;
    const totalGridWidth = (columns - 1) * horizontalSpacing;
    const gatewayX = totalGridWidth / 2;

    const gatewayColor = getStatusColor(topology.gateway.status);

    const builtNodes: DeviceNodeType[] = [
      {
        id: topology.gateway.id,
        type: "device",
        position: { x: gatewayX, y: 40 },
        data: {
          label: topology.gateway.label,
          type: topology.gateway.device_type,
          subtitle: `${topology.summary.total_devices} discovered devices`,
          status: topology.gateway.status,
          color: gatewayColor,
          icon: topology.gateway.icon,
          activeIncidentCount:
            topology.summary.incident_devices + topology.summary.affected_devices,
          totalIncidentCount: topology.summary.total_devices,
          latestIncidentId: null,
          latestIncidentStatus: null,
          latestSeverity: null,
          latestAlertType: null,
          lastSeen: null,
          telemetryAvailable: topology.live_telemetry_connected,
          description: topology.live_telemetry_connected
            ? "Connected to local Containerlab telemetry."
            : "Monitoring devices via NerveNet incident database. Live SNMP/ICMP telemetry is not connected.",
        },
      },
    ];

    topology.devices.forEach((dev, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const color = getStatusColor(dev.status);

      builtNodes.push({
        id: dev.id,
        type: "device",
        position: {
          x: col * horizontalSpacing,
          y: 280 + row * verticalSpacing,
        },
        data: {
          label: dev.label,
          type: dev.device_type,
          subtitle: dev.latest_incident_id ?? "No incidents",
          status: dev.status,
          color,
          icon: dev.icon,
          activeIncidentCount: dev.active_incident_count,
          totalIncidentCount: dev.total_incident_count,
          latestIncidentId: dev.latest_incident_id,
          latestIncidentStatus: dev.latest_incident_status,
          latestSeverity: dev.latest_severity,
          latestAlertType: dev.latest_alert_type,
          lastSeen: dev.last_seen,
          telemetryAvailable: dev.telemetry_available,
          description:
            dev.latest_incident_summary ??
            "Device discovered from NerveNet incident records.",
        },
      });
    });

    const builtEdges: Edge[] = topology.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "energy",
      style: {
        stroke: getStatusColor(edge.status as DeviceStatus),
      },
    }));

    return { nodes: builtNodes, edges: builtEdges };
  }, [topology]);

  const handleNodeClick = (_event: MouseEvent, node: Node) => {
    setSelectedDevice(node as DeviceNodeType);
  };

  return (
    <div className="space-y-4">
      {/* SUMMARY & HONEST MONITORING BANNER */}
      {topology && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="glass-card rounded-xl p-4">
            <p className="text-xs text-gray-400">Discovered Devices</p>
            <p className="text-2xl font-bold mt-1 text-white">
              {topology.summary.total_devices}
            </p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-red-500/20">
            <p className="text-xs text-gray-400">Active Incident Devices</p>
            <p className="text-2xl font-bold mt-1 text-red-300">
              {topology.summary.incident_devices}
            </p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-amber-500/20">
            <p className="text-xs text-gray-400">Affected / Fixing</p>
            <p className="text-2xl font-bold mt-1 text-amber-300">
              {topology.summary.affected_devices}
            </p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-emerald-500/20">
            <p className="text-xs text-gray-400">Resolved Devices</p>
            <p className="text-2xl font-bold mt-1 text-emerald-300">
              {topology.summary.resolved_devices}
            </p>
          </div>
        </div>
      )}

      <div
        style={{
          position: "relative",
          width: "100%",
          height: "760px",
          minHeight: "760px",
          overflow: "hidden",
          borderRadius: 14,
          backgroundColor: "#06111d",
          backgroundImage: `
            radial-gradient(rgba(90,130,150,0.18) 1px, transparent 1px)
          `,
          backgroundSize: "32px 32px",
        }}
      >
        {/* CANVAS */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100%",
            height: "100%",
            zIndex: 1,
          }}
        >
          {!loading && !error && (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodeClick={handleNodeClick}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.25}
              maxZoom={1.5}
              style={{
                width: "100%",
                height: "100%",
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#203447" gap={32} size={1} />
              <Controls />
              <MiniMap
                nodeColor={(node) => {
                  return (node.data as DeviceData).color;
                }}
                maskColor="rgba(2, 10, 20, 0.75)"
              />
            </ReactFlow>
          )}
        </div>

        {/* GLOBAL CANVAS STYLES */}
        <style>
          {`
            .react-flow {
              width: 100% !important;
              height: 100% !important;
              background: transparent !important;
            }

            .react-flow__node {
              background: transparent !important;
              border: none !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              padding: 0 !important;
              outline: none !important;
              overflow: visible !important;
            }

            .react-flow__node.selected {
              background: transparent !important;
              border: none !important;
              box-shadow: none !important;
            }

            .react-flow__node:focus,
            .react-flow__node:focus-visible {
              outline: none !important;
            }

            .react-flow__controls {
              background: #0c1b2a !important;
              border: 1px solid #263b4d !important;
            }

            .react-flow__controls-button {
              background: #0c1b2a !important;
              fill: #cbd5e1 !important;
              border-bottom: 1px solid #263b4d !important;
            }

            .react-flow__minimap {
              background: #0c1b2a !important;
              border: 1px solid #263b4d !important;
            }

            .react-flow__attribution {
              display: none !important;
            }
          `}
        </style>

        {/* HEADER */}
        <div
          style={{
            position: "absolute",
            top: 22,
            left: 25,
            zIndex: 5,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              color: "#e2e8f0",
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: 1,
            }}
          >
            NETWORK TOPOLOGY
          </div>

          <div
            style={{
              color: "#94a3b8",
              fontSize: 11,
              marginTop: 5,
            }}
          >
            {topology?.live_telemetry_connected
              ? "LIVE CONTAINERLAB TOPOLOGY"
              : "INCIDENT-DERIVED DEVICE INVENTORY · LIVE TELEMETRY DISCONNECTED"}
          </div>
        </div>

        {/* MONITORING STATUS & REFRESH */}
        <div
          style={{
            position: "absolute",
            top: 22,
            right: 25,
            zIndex: 6,
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: topology?.live_telemetry_connected ? "#28e6c1" : "#ffb547",
              fontSize: 10,
              fontWeight: 700,
              background: "rgba(6,17,29,0.88)",
              border: "1px solid #203447",
              padding: "6px 10px",
              borderRadius: 8,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: topology?.live_telemetry_connected
                  ? "#28e6c1"
                  : "#ffb547",
                boxShadow: `0 0 10px ${
                  topology?.live_telemetry_connected ? "#28e6c1" : "#ffb547"
                }`,
              }}
            />
            {topology?.live_telemetry_connected
              ? "LIVE TELEMETRY CONNECTED"
              : "TELEMETRY UNAVAILABLE (DB DERIVED)"}
          </div>

          <button
            type="button"
            onClick={() => void loadTopology()}
            disabled={loading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 11px",
              borderRadius: 8,
              border: "1px solid #263b4d",
              background: "#0c1b2a",
              color: "#e2e8f0",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {/* LOADING / ERROR OVERLAY */}
        {(loading || error) && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: error ? "#fca5a5" : "#cbd5e1",
              fontSize: 14,
              padding: 24,
              textAlign: "center",
            }}
          >
            {loading ? "Loading device topology from NerveNet..." : error}
          </div>
        )}

        {/* DEVICE INSPECTOR */}
        {selectedDevice && (
          <div
            style={{
              position: "absolute",
              top: 75,
              right: 20,
              zIndex: 10,
              width: 300,
              padding: 20,
              borderRadius: 14,
              border: `1px solid ${selectedDevice.data.color}66`,
              background: "rgba(8,20,33,0.97)",
              boxShadow: `0 0 25px ${selectedDevice.data.color}22`,
              color: "#e2e8f0",
              backdropFilter: "blur(15px)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 800 }}>
                DEVICE INSPECTOR
              </div>

              <button
                type="button"
                onClick={() => setSelectedDevice(null)}
                aria-label="Close device inspector"
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#94a3b8",
                  cursor: "pointer",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  width: 45,
                  height: 45,
                  borderRadius: 10,
                  border: `1px solid ${selectedDevice.data.color}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: selectedDevice.data.color,
                  flexShrink: 0,
                }}
              >
              {renderDeviceIcon(
                selectedDevice.data.icon,
                24,
                selectedDevice.data.color
              )}
              </div>

              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    wordBreak: "break-word",
                  }}
                >
                  {selectedDevice.data.label}
                </div>

                <div
                  style={{
                    fontSize: 10,
                    color: "#64748b",
                    marginTop: 4,
                  }}
                >
                  {selectedDevice.data.type}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: `${selectedDevice.data.color}12`,
                color: selectedDevice.data.color,
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 11,
                fontWeight: 700,
                marginBottom: 14,
              }}
            >
              {selectedDevice.data.status === "RESOLVED" ||
              selectedDevice.data.status === "ACTIVE" ? (
                <CheckCircle2 size={15} />
              ) : (
                <AlertTriangle size={15} />
              )}

              {selectedDevice.data.status}
            </div>

            <div
              style={{
                fontSize: 11,
                color: "#94a3b8",
                marginBottom: 14,
                lineHeight: 1.6,
              }}
            >
              {selectedDevice.data.description}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              <Metric
                icon={<AlertTriangle size={14} />}
                label="ACTIVE INCIDENTS"
                value={String(selectedDevice.data.activeIncidentCount)}
              />

              <Metric
                icon={<Activity size={14} />}
                label="TOTAL RECORDS"
                value={String(selectedDevice.data.totalIncidentCount)}
              />

              <Metric
                icon={<Info size={14} />}
                label="LATEST SEVERITY"
                value={(
                  selectedDevice.data.latestSeverity ?? "N/A"
                ).toUpperCase()}
              />

              <Metric
                icon={<Clock size={14} />}
                label="LIVE TELEMETRY"
                value={
                  selectedDevice.data.telemetryAvailable
                    ? "CONNECTED"
                    : "UNAVAILABLE"
                }
              />
            </div>

            {selectedDevice.data.lastSeen && (
              <div
                style={{
                  marginTop: 12,
                  fontSize: 10,
                  color: "#64748b",
                }}
              >
                Last seen: {formatBackendDate(selectedDevice.data.lastSeen)}
              </div>
            )}
          </div>
        )}

        {/* LEGEND */}
        <div
          style={{
            position: "absolute",
            bottom: 18,
            left: 20,
            zIndex: 5,
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #203447",
            background: "rgba(6,17,29,0.92)",
            pointerEvents: "none",
          }}
        >
          <Legend color="#28e6c1" label="RESOLVED / ACTIVE HUB" />
          <Legend color="#ff3d91" label="INCIDENT" />
          <Legend color="#ffb547" label="AFFECTED / FIXING" />
        </div>
      </div>

      {/* UNAVAILABLE MONITORING PROBES DISCLOSURE */}
      {topology && topology.unavailable_probes.length > 0 && (
        <section className="glass-card rounded-xl p-4 text-xs text-gray-300 space-y-1.5">
          <p className="font-semibold text-[#E0B2A7]">
            Monitoring & Telemetry Status
          </p>
          {topology.unavailable_probes.map((probe) => (
            <p key={probe} className="text-gray-400">
              • {probe}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

// --------------------------------------------------
// EXPORT
// --------------------------------------------------

export default function NetworkTopology({
  accessToken,
  onUnauthorized,
}: NetworkTopologyProps) {
  return (
    <ReactFlowProvider>
      <NetworkTopologyContent
        accessToken={accessToken}
        onUnauthorized={onUnauthorized}
      />
    </ReactFlowProvider>
  );
}
