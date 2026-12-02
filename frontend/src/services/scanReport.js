import { jsPDF } from "jspdf";

function formatClassName(name) {
  if (name.toLowerCase() === "notumor") return "No Tumor";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function safeFileName(name) {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    || "mri-scan";
}

export function downloadScanReport({ fileName, modelName, result }) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 15;
  const outputName = formatClassName(result.predicted_class);

  pdf.setFillColor(5, 11, 20);
  pdf.rect(0, 0, pageWidth, 39, "F");
  pdf.setTextColor(94, 234, 212);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("NEUROSCAN // AI", margin, 15);
  pdf.setTextColor(236, 247, 247);
  pdf.setFontSize(17);
  pdf.text("MRI Analysis Report", margin, 27);
  pdf.setTextColor(103, 128, 138);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Generated ${new Date(result.scannedAt).toLocaleString()}`, margin, 35);

  pdf.setTextColor(31, 49, 60);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("MODEL OUTPUT", margin, 51);
  pdf.setFontSize(17);
  pdf.text(`${outputName} · ${Number(result.confidence).toFixed(2)}% confidence`, margin, 61);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`Input: ${fileName}`, margin, 69, { maxWidth: pageWidth - margin * 2 });
  pdf.text(`Model: ${modelName || "Model information unavailable"}  |  API round trip: ${result.latencyMs} ms`, margin, 75, { maxWidth: pageWidth - margin * 2 });

  const imageY = 88;
  const imageSize = 55;
  const gap = (pageWidth - margin * 2 - imageSize * 3) / 2;
  const images = [
    ["Original MRI", result.original_mri],
    ["Grad-CAM heatmap", result.gradcam_heatmap],
    ["MRI overlay", result.gradcam_overlay],
  ];

  images.forEach(([label, image], index) => {
    const x = margin + index * (imageSize + gap);
    pdf.setTextColor(78, 105, 117);
    pdf.setFontSize(8);
    pdf.text(label, x, imageY - 4);
    pdf.addImage(image, "PNG", x, imageY, imageSize, imageSize, undefined, "FAST");
    pdf.setDrawColor(192, 211, 214);
    pdf.rect(x, imageY, imageSize, imageSize);
  });

  const probabilityY = imageY + imageSize + 18;
  pdf.setTextColor(31, 49, 60);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("CLASS PROBABILITIES", margin, probabilityY);

  Object.entries(result.probabilities).forEach(([name, value], index) => {
    const rowY = probabilityY + 10 + index * 10;
    const percentage = Math.min(100, Math.max(0, Number(value) * 100));
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(48, 69, 80);
    pdf.text(formatClassName(name), margin, rowY);
    pdf.text(`${percentage.toFixed(2)}%`, pageWidth - margin, rowY, { align: "right" });
    pdf.setFillColor(224, 235, 236);
    pdf.roundedRect(margin, rowY + 2, pageWidth - margin * 2, 2, 1, 1, "F");
    if (percentage > 0) {
      pdf.setFillColor(name === result.predicted_class ? 24 : 38, name === result.predicted_class ? 160 : 190, name === result.predicted_class ? 151 : 181);
      pdf.rect(margin, rowY + 2, (pageWidth - margin * 2) * (percentage / 100), 2, "F");
    }
  });

  pdf.setDrawColor(205, 218, 219);
  pdf.line(margin, 260, pageWidth - margin, 260);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(145, 83, 55);
  pdf.text("AI-assisted result. Not a medical diagnosis.", margin, 268);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(78, 96, 105);
  pdf.text("Consult a qualified radiologist. Do not use this report as a substitute for clinical assessment.", margin, 275, { maxWidth: pageWidth - margin * 2 });
  pdf.setFontSize(7);
  pdf.text("This report contains model-generated probabilities and visual explanations for research use.", margin, 285);

  pdf.setProperties({ title: "NEUROSCAN MRI Analysis Report", subject: "AI-assisted MRI research result" });
  pdf.save(`${safeFileName(fileName)}-neuroscan-report.pdf`);
}
