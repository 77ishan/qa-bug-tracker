interface Props {
  value: string;
  type: "severity" | "status" | "priority";
}

const labels: Record<string, string> = {
  in_progress: "In Progress",
  fixed: "Fixed",
  p1: "P1 – Critical",
  p2: "P2 – High",
  p3: "P3 – Medium",
  p4: "P4 – Low",
};

export default function Badge({ value, type }: Props) {
  const className = `badge badge-${value}`;
  const label = labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
  return <span className={className}>{label}</span>;
}
