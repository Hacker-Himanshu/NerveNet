
import { useMemo, useState } from "react";

import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Network,
  XCircle,
} from "lucide-react";

import "@xyflow/react/dist/style.css";

type DeviceData = {
  label: string;
  status: "Online" | "Incident" | "Affected";
  description: string;
  ip: string;
  deviceType: string;
  connected: string[];
  issue: string;
  action: string;
};

function DeviceNode({ data, selected }: NodeProps<Node<DeviceData>>) {
  const statusConfig = {
    Online: {
      color: "#28734D",
      background: "#183B2C",
      text: "#A8D8B9",
    },
    Incident: {
      color: "#8B493B",
      background: "#492923",
      text: "#E6A394",
    },
    Affected: {
      color: "#A66B32",
      background: "#49351F",
      text: "#E7BD86",
    },
  }[data.status];

  return (
    <div
      style={{
        width: 190,
        padding: 16,
        borderRadius: 12,
        background: "#858987",
        border: `2px solid ${selected ? "#D99A83" : statusConfig.color}`,
        color: "#202326",
        boxShadow: selected
          ? "0 0 0 4px #8B493B45, 0 8px 24px #00000050"
          : "0 4px 12px #00000030",
        cursor: "pointer",
        transition: "all 180ms ease",
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: "#D99A83", width: 8, height: 8 }}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-sm">
          {data.label}
        </div>

        <Activity size={15} color={statusConfig.color} />
      </div>

      <div className="text-xs mt-2 opacity-75">
        {data.description}
      </div>

      <div
        className="inline-flex items-center gap-1.5 mt-3 px-2 py-1 rounded-md text-xs font-bold"
        style={{
          background: statusConfig.background,
          color: statusConfig.text,
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{ background: statusConfig.text }}
        />
        {data.status}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: "#D99A83", width: 8, height: 8 }}
      />
    </div>
  );
}

const nodeTypes = {
  device: DeviceNode,
};

const initialNodes: Node<DeviceData>[] = [
  {
    id: "router",
    type: "device",
    position: { x: 300, y: 30 },
    data: {
      label: "Core Router",
      status: "Online",
      description: "Main network gateway",
      ip: "192.168.1.1",
      deviceType: "Router",
      connected: ["Core Switch"],
      issue: "No issue detected in demo data.",
      action: "Continue monitoring router connectivity.",
    },
  },
  {
    id: "switch",
    type: "device",
    position: { x: 300, y: 200 },
    data: {
      label: "Core Switch",
      status: "Incident",
      description: "Possible connectivity issue",
      ip: "192.168.1.2",
      deviceType: "Network Switch",
      connected: [
        "Core Router",
        "VPN Gateway",
        "Application Server",
        "Test Endpoint",
      ],
      issue: "Possible uplink connectivity failure.",
      action: "Inspect uplink connectivity and run a switch health check.",
    },
  },
  {
    id: "vpn",
    type: "device",
    position: { x: 30, y: 370 },
    data: {
      label: "VPN Gateway",
      status: "Online",
      description: "Remote access gateway",
      ip: "192.168.1.10",
      deviceType: "VPN Gateway",
      connected: ["Core Switch"],
      issue: "No issue detected in demo data.",
      action: "Continue monitoring VPN connectivity.",
    },
  },
  {
    id: "server",
    type: "device",
    position: { x: 300, y: 370 },
    data: {
      label: "Application Server",
      status: "Online",
      description: "Hosts the application",
      ip: "192.168.1.20",
      deviceType: "Application Server",
      connected: ["Core Switch"],
      issue: "No issue detected in demo data.",
      action: "Continue monitoring application availability.",
    },
  },
  {
    id: "endpoint",
    type: "device",
    position: { x: 570, y: 370 },
    data: {
      label: "Test Endpoint",
      status: "Affected",
      description: "Experiencing connectivity issues",
      ip: "192.168.1.50",
      deviceType: "Client Endpoint",
      connected: ["Core Switch"],
      issue: "Possible network connectivity disruption.",
      action: "Check endpoint connectivity and test communication with the gateway.",
    },
  },
];

const initialEdges: Edge[] = [
  {
    id: "e1",
    source: "router",
    target: "switch",
    animated: true,
    style: { stroke: "#8B493B", strokeWidth: 2.5 },
  },
  {
    id: "e2",
    source: "switch",
    target: "vpn",
    style: { stroke: "#28734D", strokeWidth: 2 },
  },
  {
    id: "e3",
    source: "switch",
    target: "server",
    style: { stroke: "#28734D", strokeWidth: 2 },
  },
  {
    id: "e4",
    source: "switch",
    target: "endpoint",
    animated: true,
    style: { stroke: "#A66B32", strokeWidth: 2.5 },
  },
];

export default function NetworkTopology() {
  const [selectedDevice, setSelectedDevice] =
    useState<DeviceData | null>(null);

  const [selectedNodeId, setSelectedNodeId] =
    useState<string | null>(null);

  const networkStats = useMemo(() => {
    const online = initialNodes.filter(
      (node) => node.data.status === "Online"
    ).length;

    const incidents = initialNodes.filter(
      (node) => node.data.status === "Incident"
    ).length;

    const affected = initialNodes.filter(
      (node) => node.data.status === "Affected"
    ).length;

    return { online, incidents, affected };
  }, []);

  const clearSelection = () => {
    setSelectedDevice(null);
    setSelectedNodeId(null);
  };

  return (
    <div className="space-y-4">

      {/* NETWORK HEALTH SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl p-4 bg-[#292B2D] border border-white/10">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400">ONLINE DEVICES</p>
            <CheckCircle2 size={18} className="text-green-400" />
          </div>
          <p className="text-2xl font-bold mt-3 text-green-300">
            {networkStats.online}
          </p>
        </div>

        <div className="rounded-xl p-4 bg-[#292B2D] border border-white/10">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400">ACTIVE INCIDENTS</p>
            <AlertTriangle size={18} className="text-red-400" />
          </div>
          <p className="text-2xl font-bold mt-3 text-red-300">
            {networkStats.incidents}
          </p>
        </div>

        <div className="rounded-xl p-4 bg-[#292B2D] border border-white/10">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400">AFFECTED DEVICES</p>
            <XCircle size={18} className="text-orange-300" />
          </div>
          <p className="text-2xl font-bold mt-3 text-orange-300">
            {networkStats.affected}
          </p>
        </div>
      </div>

      {/* NETWORK LEGEND */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl bg-[#292B2D] border border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-green-600" />
          <span className="text-xs text-gray-300">Online</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#8B493B]" />
          <span className="text-xs text-gray-300">Incident</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#A66B32]" />
          <span className="text-xs text-gray-300">Affected</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <Network size={15} className="text-[#D99A83]" />
          <span className="text-xs text-gray-400">
            Select a device to inspect
          </span>
        </div>
      </div>

      {/* NETWORK MAP AND DEVICE INSPECTOR */}
      <div className="flex flex-col lg:flex-row gap-4 w-full">

        {/* NETWORK MAP */}
        <div
          className="flex-1 min-w-0 rounded-xl overflow-hidden"
          style={{
            height: 560,
            background: "#141414",
            border: "1px solid #555",
          }}
        >
          <ReactFlow
            nodes={initialNodes.map((node) => ({
              ...node,
              selected: node.id === selectedNodeId,
            }))}
            edges={initialEdges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            onNodeClick={(_, node) => {
              setSelectedDevice(node.data as DeviceData);
              setSelectedNodeId(node.id);
            }}
            onPaneClick={clearSelection}
          >
            <Background color="#555" gap={20} />
            <Controls />

            <MiniMap
              nodeColor={(node) => {
                const status = (node.data as DeviceData).status;

                if (status === "Incident") return "#8B493B";
                if (status === "Affected") return "#A66B32";

                return "#28734D";
              }}
            />
          </ReactFlow>
        </div>

        {/* DEVICE DETAILS PANEL */}
        <div
          className="w-full lg:w-72 shrink-0 rounded-xl p-5"
          style={{
            background: "#292B2D",
            border: "1px solid #494D4F",
            color: "#E5E2DC",
            minHeight: 300,
          }}
        >
          <p className="text-xs font-bold tracking-widest text-[#C98A76]">
            DEVICE INSPECTOR
          </p>

          {selectedDevice ? (
            <>
              <h3 className="text-xl font-bold mt-5">
                {selectedDevice.label}
              </h3>

              <p className="text-xs text-[#AEB1B0] mt-1">
                {selectedDevice.deviceType}
              </p>

              <div className="mt-5 p-3 rounded-lg bg-[#36393B]">
                <p className="text-xs text-[#AEB1B0]">
                  DEVICE STATUS
                </p>

                <p
                  className={`text-sm font-bold mt-2 ${
                    selectedDevice.status === "Online"
                      ? "text-[#82B99A]"
                      : selectedDevice.status === "Incident"
                      ? "text-[#D99A83]"
                      : "text-[#D5A36D]"
                  }`}
                >
                  ● {selectedDevice.status}
                </p>
              </div>

              <div className="mt-5">
                <p className="text-xs text-[#AEB1B0]">
                  IP ADDRESS
                </p>
                <p className="text-sm font-semibold mt-1">
                  {selectedDevice.ip}
                </p>
              </div>

              <div className="mt-5">
                <p className="text-xs text-[#AEB1B0]">
                  CONNECTED DEVICES
                </p>

                <div className="mt-2 space-y-2">
                  {selectedDevice.connected.map((device) => (
                    <div
                      key={device}
                      className="text-xs bg-[#36393B] rounded-md px-3 py-2"
                    >
                      ↔ {device}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <p className="text-xs text-[#AEB1B0]">
                  DETECTED ISSUE
                </p>
                <p className="text-sm mt-2 leading-relaxed">
                  {selectedDevice.issue}
                </p>
              </div>

              <div className="mt-5 p-3 rounded-lg bg-[#414345] border border-[#8B493B]">
                <p className="text-xs font-bold text-[#D99A83]">
                  RECOMMENDED ACTION
                </p>
                <p className="text-xs mt-2 leading-relaxed text-[#E5E2DC]">
                  {selectedDevice.action}
                </p>
              </div>

              <button
                onClick={clearSelection}
                className="w-full mt-5 rounded-lg py-2 text-xs font-semibold bg-[#8B493B] hover:bg-[#713D30] text-white transition"
              >
                Clear Selection
              </button>
            </>
          ) : (
            <div className="mt-10 text-center">
              <div className="text-4xl text-[#8B493B]">
                <Network size={36} className="mx-auto" />
              </div>

              <p className="text-sm font-semibold mt-4">
                No Device Selected
              </p>

              <p className="text-xs text-[#AEB1B0] mt-2 leading-relaxed">
                Click any device on the network map to inspect its details.
              </p>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Demo network visualization. Device states and connection health
        are simulated and do not represent live infrastructure.
      </p>
    </div>
  );
}
