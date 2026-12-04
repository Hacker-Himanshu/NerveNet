import { useState } from "react";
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
  Cpu,
  HardDrive,
  Clock,
  Activity,
  X,
  AlertTriangle,
  CheckCircle2,
  Monitor,
} from "lucide-react";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type DeviceData = {
  label: string;
  type: string;
  ip: string;
  status: "ONLINE" | "INCIDENT" | "AFFECTED";
  color: string;
  icon: string;
  cpu: string;
  memory: string;
  latency: string;
  description: string;
};

type DeviceNodeType = Node<DeviceData, "device">;

// --------------------------------------------------
// DEVICE ICONS
// --------------------------------------------------

const deviceIcons = {
  router: Router,
  switch: Network,
  vpn: ShieldCheck,
  server: Server,
  endpoint: Wifi,
};

function getDeviceIcon(icon: string) {
  return (
    deviceIcons[icon as keyof typeof deviceIcons] || Monitor
  );
}

// --------------------------------------------------
// SQUARE DEVICE CARD
// --------------------------------------------------

function DeviceNode({ data, selected }: NodeProps<DeviceNodeType>) {
  const Icon = getDeviceIcon(data.icon);

  const statusColor =
    data.status === "INCIDENT"
      ? "#ff3d91"
      : data.status === "AFFECTED"
      ? "#ffb547"
      : "#28e6c1";

  const cardStyle: CSSProperties = {
    width: 170,
    height: 155,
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

      <Icon
        size={27}
        color={data.color}
        strokeWidth={1.8}
        style={{
          filter: `drop-shadow(0 0 7px ${data.color})`,
        }}
      />

      <div
        style={{
          fontSize: 13,
          fontWeight: 700,
          textAlign: "center",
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
          color: "#64748b",
          fontFamily: "monospace",
        }}
      >
        {data.ip}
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
        <animateMotion
          dur="3s"
          repeatCount="indefinite"
          path={path}
        />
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
// NETWORK NODES
// --------------------------------------------------

const initialNodes: DeviceNodeType[] = [
  {
    id: "router",
    type: "device",
    position: { x: 390, y: 80 },
    data: {
      label: "Core Router",
      type: "NETWORK ROUTER",
      ip: "192.168.1.1",
      status: "ONLINE",
      color: "#28e6c1",
      icon: "router",
      cpu: "24%",
      memory: "38%",
      latency: "12 ms",
      description: "Main network routing device.",
    },
  },
  {
    id: "switch",
    type: "device",
    position: { x: 390, y: 320 },
    data: {
      label: "Core Switch",
      type: "NETWORK SWITCH",
      ip: "192.168.1.2",
      status: "INCIDENT",
      color: "#ff3d91",
      icon: "switch",
      cpu: "92%",
      memory: "86%",
      latency: "245 ms",
      description:
        "High resource usage detected. This incident requires investigation.",
    },
  },
  {
    id: "vpn",
    type: "device",
    position: { x: 50, y: 590 },
    data: {
      label: "VPN Gateway",
      type: "SECURE GATEWAY",
      ip: "192.168.1.10",
      status: "ONLINE",
      color: "#28e6c1",
      icon: "vpn",
      cpu: "31%",
      memory: "42%",
      latency: "18 ms",
      description: "Secure remote access gateway.",
    },
  },
  {
    id: "server",
    type: "device",
    position: { x: 390, y: 590 },
    data: {
      label: "Application Server",
      type: "SERVER NODE",
      ip: "192.168.1.20",
      status: "ONLINE",
      color: "#28e6c1",
      icon: "server",
      cpu: "45%",
      memory: "61%",
      latency: "22 ms",
      description: "Hosts the main application services.",
    },
  },
  {
    id: "endpoint",
    type: "device",
    position: { x: 730, y: 590 },
    data: {
      label: "Test Endpoint",
      type: "CLIENT NODE",
      ip: "192.168.1.50",
      status: "AFFECTED",
      color: "#ffb547",
      icon: "endpoint",
      cpu: "68%",
      memory: "73%",
      latency: "185 ms",
      description: "Elevated latency detected on this endpoint.",
    },
  },
];

// --------------------------------------------------
// NETWORK EDGES
// --------------------------------------------------

const initialEdges: Edge[] = [
  {
    id: "router-switch",
    source: "router",
    target: "switch",
    type: "energy",
    style: { stroke: "#28e6c1" },
  },
  {
    id: "switch-vpn",
    source: "switch",
    target: "vpn",
    type: "energy",
    style: { stroke: "#28e6c1" },
  },
  {
    id: "switch-server",
    source: "switch",
    target: "server",
    type: "energy",
    style: { stroke: "#28e6c1" },
  },
  {
    id: "switch-endpoint",
    source: "switch",
    target: "endpoint",
    type: "energy",
    style: { stroke: "#ffb547" },
  },
];

// --------------------------------------------------
// METRIC COMPONENT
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
          fontSize: 15,
          fontWeight: 700,
        }}
      >
        {value}
      </div>
    </div>
  );
}

// --------------------------------------------------
// LEGEND
// --------------------------------------------------

function Legend({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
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

function NetworkTopologyContent() {
  const [selectedDevice, setSelectedDevice] =
    useState<DeviceNodeType | null>(null);

  const handleNodeClick = (
    _event: MouseEvent,
    node: Node
  ) => {
    setSelectedDevice(node as DeviceNodeType);
  };

  return (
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
        <ReactFlow
          nodes={initialNodes}
          edges={initialEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeClick={handleNodeClick}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.3}
          maxZoom={1.5}
          style={{
            width: "100%",
            height: "100%",
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            color="#203447"
            gap={32}
            size={1}
          />

          <Controls />

          <MiniMap
            nodeColor={(node) => {
              return (node.data as DeviceData).color;
            }}
            maskColor="rgba(2, 10, 20, 0.75)"
          />
        </ReactFlow>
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
            color: "#64748b",
            fontSize: 11,
            marginTop: 5,
          }}
        >
          LIVE NETWORK INFRASTRUCTURE MONITORING
        </div>
      </div>

      {/* MONITORING STATUS */}

      <div
        style={{
          position: "absolute",
          top: 25,
          right: 25,
          zIndex: 5,
          display: "flex",
          alignItems: "center",
          gap: 8,
          color: "#28e6c1",
          fontSize: 10,
          fontWeight: 700,
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            background: "#28e6c1",
            boxShadow: "0 0 10px #28e6c1",
          }}
        />
        NETWORK MONITORING ACTIVE
      </div>

      {/* DEVICE INSPECTOR */}

      {selectedDevice && (
        <div
          style={{
            position: "absolute",
            top: 75,
            right: 20,
            zIndex: 10,
            width: 280,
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
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 800 }}>
              DEVICE INSPECTOR
            </div>

            <button
              onClick={() => setSelectedDevice(null)}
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
              marginBottom: 18,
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
              }}
            >
              {(() => {
                const Icon = getDeviceIcon(
                  selectedDevice.data.icon
                );
                return <Icon size={24} />;
              })()}
            </div>

            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>
                {selectedDevice.data.label}
              </div>

              <div
                style={{
                  fontSize: 10,
                  color: "#64748b",
                  marginTop: 4,
                }}
              >
                {selectedDevice.data.ip}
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
              marginBottom: 16,
            }}
          >
            {selectedDevice.data.status === "ONLINE" ? (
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
              marginBottom: 16,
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
              icon={<Cpu size={15} />}
              label="CPU USAGE"
              value={selectedDevice.data.cpu}
            />

            <Metric
              icon={<HardDrive size={15} />}
              label="MEMORY"
              value={selectedDevice.data.memory}
            />

            <Metric
              icon={<Clock size={15} />}
              label="LATENCY"
              value={selectedDevice.data.latency}
            />

            <Metric
              icon={<Activity size={15} />}
              label="DEVICE"
              value="ACTIVE"
            />
          </div>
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
        <Legend color="#28e6c1" label="ONLINE" />
        <Legend color="#ff3d91" label="INCIDENT" />
        <Legend color="#ffb547" label="AFFECTED" />
      </div>
    </div>
  );
}

// --------------------------------------------------
// EXPORT
// --------------------------------------------------

export default function NetworkTopology() {
  return (
    <ReactFlowProvider>
      <NetworkTopologyContent />
    </ReactFlowProvider>
  );
}