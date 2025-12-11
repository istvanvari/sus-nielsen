// ---------- CSV PARSE ----------
function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);

  const data = lines.slice(1).map((line) => {
    const values = line.split(",").map((v) => Number(v));
    return values.slice(4);
  });
  const meta = lines.slice(1).map((line) => {
    const values = line.split(",");
    return values.slice(0, 4);
  });
  console.log(data);
  return [data, meta];
}

// ---------- METRIC CALCULATION ----------
function computeSus(row) {
  const q = row.slice(0, 10);
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const val = q[i];
    if (i % 2 === 0) {
      // q1,3,5,7,9
      sum += val - 1;
    } else {
      // q2,4,6,8,10
      sum += 5 - val;
    }
  }
  return sum * 2.5; // 0–100
}

function computeHeuristics(row) {
  let sum = row.slice(10).reduce((a, b) => a + b, 0);
  return sum / 10; // 1–5
}

function computeHybrid(sus, h) {
  const susNorm = sus / 100; // 0–1
  const hNorm = (h - 1) / 4; // 1–5 -> 0–1
  const hybrid01 = 0.6 * susNorm + 0.4 * hNorm;
  return hybrid01 * 100; // 0–100 for display
}

function interpretSus(sus) {
  if (sus < 68) return "нижче середнього";
  if (sus < 80) return "середній";
  return "високий";
}

function interpretHeuristics(h) {
  if (h < 3) return "низький";
  if (h < 4) return "середній";
  return "високий";
}

function interpretHybrid(hybridValue, stats) {
  const { mean, sd, lowThreshold, highThreshold } = stats;
  if (Number.isNaN(hybridValue) || Number.isNaN(mean) || Number.isNaN(sd)) {
    return "невизначено";
  }

  if (hybridValue < lowThreshold) {
    return "низький рівень Hybrid (нижче середнього − σ)";
  }
  if (hybridValue > highThreshold) {
    return "високий рівень Hybrid (вище середнього + σ)";
  }
  return "середній рівень Hybrid (у межах ±σ від середнього)";
}

// Функція для обчислення середнього та SD для Hybrid
function computeHybridStats(respondents) {
  const hybridValues = respondents.map((r) => r.hybrid);
  const n = hybridValues.length;
  if (n === 0) {
    return {
      mean: NaN,
      sd: NaN,
      lowThreshold: NaN,
      highThreshold: NaN,
    };
  }

  // середнє
  const meanHybrid = hybridValues.reduce((a, b) => a + b, 0) / n;

  // дисперсія (sample variance) та SD
  const variance =
    hybridValues.reduce((acc, h) => {
      const diff = h - meanHybrid;
      return acc + diff * diff;
    }, 0) /
    (n - 1);
  const sdHybrid = Math.sqrt(variance);

  const lowThreshold = meanHybrid - sdHybrid;
  const highThreshold = meanHybrid + sdHybrid;

  return {
    mean: meanHybrid,
    sd: sdHybrid,
    lowThreshold,
    highThreshold,
  };
}

// ---------- DASHBOARD UPDATE ----------
let comparisonChart = null;
let platformPieChart = null;
let devicePieChart = null;
let susItemsMoodleClassroomChart = null;
let heurItemsMoodleClassroomChart = null;
let susHybridClassTableBody = null;
let hybDistributionChart = null;

function buildDashboard([data, meta]) {
  // Обчислення для кожного респондента
  const respondents = data.map((row, i) => {
    const sus = computeSus(row);
    const h = computeHeuristics(row);
    const hybrid = computeHybrid(sus, h);
    return {
      platform: meta[i][2],
      device: meta[i][3],
      sus,
      h,
      hybrid,
    };
  });

  // --- HYBRID DASHBOARD: СТАТИСТИКА ТА РОЗПОДІЛ ---
  const hybridStats = computeHybridStats(respondents);
  const hybridValues = respondents.map((r) => r.hybrid);
  const nHybrid = hybridValues.length || 1;

  // Заповнюємо card зі статистикою
  const hybMeanEl = document.getElementById("hyb-mean");
  const hybSdEl = document.getElementById("hyb-sd");
  const hybLowThEl = document.getElementById("hyb-low-th");
  const hybHighThEl = document.getElementById("hyb-high-th");
  const hybInfoEl = document.getElementById("hybrid-intervals-info");

  if (hybMeanEl && !Number.isNaN(hybridStats.mean)) {
    hybMeanEl.textContent = hybridStats.mean.toFixed(1);
    hybSdEl.textContent = hybridStats.sd.toFixed(1);
    hybLowThEl.textContent = hybridStats.lowThreshold.toFixed(1);
    hybHighThEl.textContent = hybridStats.highThreshold.toFixed(1);

    if (hybInfoEl) {
      hybInfoEl.textContent =
        `На основі середнього значення Hybrid = ${hybridStats.mean.toFixed(
          1
        )} ` +
        `та стандартного відхилення σ = ${hybridStats.sd.toFixed(1)} ` +
        `значення нижче ${hybridStats.lowThreshold.toFixed(1)} ` +
        `класифікуються як низький рівень Hybrid, у діапазоні ` +
        `${hybridStats.lowThreshold.toFixed(
          1
        )}–${hybridStats.highThreshold.toFixed(1)} ` +
        `— як прийнятний рівень, а вище ` +
        `${hybridStats.highThreshold.toFixed(
          1
        )} — як високий рівень гібридної юзабіліті.`;
    }
  }

  // Рахуємо кількість респондентів за трьома рівнями Hybrid
  let hybLowCount = 0;
  let hybMidCount = 0;
  let hybHighCount = 0;

  hybridValues.forEach((h) => {
    if (h < hybridStats.lowThreshold) {
      hybLowCount++;
    } else if (h > hybridStats.highThreshold) {
      hybHighCount++;
    } else {
      hybMidCount++;
    }
  });

  const hybLevelsBody = document.getElementById("hyb-levels-table-body");
  if (hybLevelsBody) {
    hybLevelsBody.innerHTML = "";
    const rows = [
      {
        label: `Низький (< ${hybridStats.lowThreshold.toFixed(1)})`,
        count: hybLowCount,
      },
      {
        label: `Середній (${hybridStats.lowThreshold.toFixed(
          1
        )}–${hybridStats.highThreshold.toFixed(1)})`,
        count: hybMidCount,
      },
      {
        label: `Високий (> ${hybridStats.highThreshold.toFixed(1)})`,
        count: hybHighCount,
      },
    ];
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      const pct = (row.count / nHybrid) * 100;
      tr.innerHTML = `
      <td>${row.label}</td>
      <td>${row.count}</td>
      <td>${pct.toFixed(1)}</td>
    `;
      hybLevelsBody.appendChild(tr);
    });
  }

  // Bar chart розподілу Hybrid по біннах із кроком 10
  const hybBins = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const hybBinLabels = [
    "0-10",
    "10-20",
    "20-30",
    "30-40",
    "40-50",
    "50-60",
    "60-70",
    "70-80",
    "80-90",
    "90-100",
  ];
  const hybBinCounts = Array(hybBinLabels.length).fill(0);

  hybridValues.forEach((h) => {
    for (let i = 0; i < hybBins.length - 1; i++) {
      if (h >= hybBins[i] && h < hybBins[i + 1]) {
        hybBinCounts[i]++;
        return;
      }
    }
    if (h === 100) {
      hybBinCounts[hybBinCounts.length - 1]++;
    }
  });

  // решта коду створення hybDistributionChart лишається такою самою
  const hybDistCtx = document
    .getElementById("hyb-distribution-chart")
    ?.getContext("2d");
  if (hybDistCtx) {
    if (hybDistributionChart) hybDistributionChart.destroy();
    hybDistributionChart = new Chart(hybDistCtx, {
      type: "bar",
      data: {
        labels: hybBinLabels,
        datasets: [
          {
            label: "Кількість респондентів",
            data: hybBinCounts,
            backgroundColor: "rgba(75, 192, 192, 0.7)",
          },
        ],
      },
      options: {
        responsive: true,
        scales: {
          x: {
            title: { display: true, text: "Інтервали Hybrid (0–100)" },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: "Кількість респондентів" },
          },
        },
      },
    });
  }

  // Групування за платформами
  const groups = {}; // platform -> {susSum, hSum, hybridSum, count}
  respondents.forEach((r) => {
    if (!groups[r.platform]) {
      groups[r.platform] = { susSum: 0, hSum: 0, hybridSum: 0, count: 0 };
    }
    groups[r.platform].susSum += r.sus;
    groups[r.platform].hSum += r.h;
    groups[r.platform].hybridSum += r.hybrid;
    groups[r.platform].count += 1;
  });

  // Платформи: Moodle vs Classroom (Google Classroom)
  let moodleCount = 0;
  let classroomCount = 0;

  respondents.forEach((r) => {
    const p = (r.platform || "").toLowerCase();
    if (p.includes("moodle")) moodleCount++;
    else if (p.includes("classroom")) classroomCount++;
  });

  // Пристрої: ПК vs телефон/планшет
  let pcCount = 0;
  let mobileTabletCount = 0;

  respondents.forEach((r) => {
    const d = (r.device || "").toLowerCase();
    if (d.includes("pc") || d.includes("пк")) {
      pcCount++;
    } else if (
      d.includes("phone") ||
      d.includes("телефон") ||
      d.includes("tablet") ||
      d.includes("планшет")
    ) {
      mobileTabletCount++;
    }
  });

  // ---- PIE CHART: PLATFORM (Moodle vs Classroom) ----
  const platformCtx = document
    .getElementById("platform-pie-chart")
    .getContext("2d");
  if (platformPieChart) platformPieChart.destroy();
  platformPieChart = new Chart(platformCtx, {
    type: "pie",
    data: {
      labels: ["Moodle", "Classroom"],
      datasets: [
        {
          data: [moodleCount, classroomCount],
          backgroundColor: [
            "rgba(54, 162, 235, 0.7)",
            "rgba(255, 159, 64, 0.7)",
          ],
          borderColor: ["rgba(54, 162, 235, 1)", "rgba(255, 159, 64, 1)"],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
    },
  });

  // ---- PIE CHART: DEVICE (ПК vs телефон/планшет) ----
  const deviceCtx = document
    .getElementById("device-pie-chart")
    .getContext("2d");
  if (devicePieChart) devicePieChart.destroy();
  devicePieChart = new Chart(deviceCtx, {
    type: "pie",
    data: {
      labels: ["ПК", "Телефон + планшет"],
      datasets: [
        {
          data: [pcCount, mobileTabletCount],
          backgroundColor: [
            "rgba(99, 132, 255, 0.7)",
            "rgba(75, 192, 192, 0.7)",
          ],
          borderColor: ["rgba(99, 132, 255, 1)", "rgba(75, 192, 192, 1)"],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
    },
  });

  // Підсумкова таблиця
  const summaryBody = document.getElementById("summary-table-body");
  summaryBody.innerHTML = "";

  const platforms = Object.keys(groups);
  const avgByPlatform = {};

  platforms.forEach((p) => {
    const g = groups[p];
    const meanSus = g.susSum / g.count;
    const meanH = g.hSum / g.count;
    const meanHybrid = g.hybridSum / g.count;
    avgByPlatform[p] = { meanSus, meanH, meanHybrid };

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${p}</td>
      <td>${g.count}</td>
      <td>${meanSus.toFixed(1)}</td>
      <td>${(meanH * 20).toFixed(1)}</td>
      <td>${meanHybrid.toFixed(1)}</td>
    `;
    summaryBody.appendChild(tr);
  });
  // Suмарний рядок
  const tr2 = document.createElement("tr");
  tr2.innerHTML = `
      <th>Разом</th>
      <th>${respondents.length}</th>
      <th>${(
        respondents.reduce((acc, r) => acc + r.sus, 0) / respondents.length
      ).toFixed(1)}</th>
      <th>${(
        (respondents.reduce((acc, r) => acc + r.h, 0) / respondents.length) *
        20
      ).toFixed(1)}</th>
      <th>${(
        respondents.reduce((acc, r) => acc + r.hybrid, 0) / respondents.length
      ).toFixed(1)}</th>  
    `;
  summaryBody.appendChild(tr2);

  // Витягуємо Moodle та Classroom
  const moodle = avgByPlatform["Moodle"] || {
    meanSus: NaN,
    meanH: NaN,
    meanHybrid: NaN,
  };
  const classroom = avgByPlatform["Google Classroom"] ||
    avgByPlatform["Classroom"] || { meanSus: NaN, meanH: NaN, meanHybrid: NaN };

  // --- Заповнюємо картки Moodle ---
  const ms = document.getElementById("moodle-sus");
  const mh = document.getElementById("moodle-h");
  const mhy = document.getElementById("moodle-hybrid");

  ms.textContent = isNaN(moodle.meanSus) ? "–" : moodle.meanSus.toFixed(1);
  mh.textContent = isNaN(moodle.meanH) ? "–" : (moodle.meanH * 20).toFixed(1);
  mhy.textContent = isNaN(moodle.meanHybrid)
    ? "–"
    : moodle.meanHybrid.toFixed(1);

  document.getElementById("moodle-sus-interpretation").textContent = isNaN(
    moodle.meanSus
  )
    ? ""
    : interpretSus(moodle.meanSus);
  document.getElementById("moodle-h-interpretation").textContent = isNaN(
    moodle.meanH
  )
    ? ""
    : interpretHeuristics(moodle.meanH);
  document.getElementById("moodle-hybrid-interpretation").textContent = isNaN(
    moodle.meanHybrid
  )
    ? ""
    : interpretHybrid(moodle.meanHybrid, hybridStats);

  // --- Заповнюємо картки Classroom ---
  const cs = document.getElementById("classroom-sus");
  const ch = document.getElementById("classroom-h");
  const chy = document.getElementById("classroom-hybrid");

  cs.textContent = isNaN(classroom.meanSus)
    ? "–"
    : classroom.meanSus.toFixed(1);
  ch.textContent = isNaN(classroom.meanH)
    ? "–"
    : (classroom.meanH * 20).toFixed(1);
  chy.textContent = isNaN(classroom.meanHybrid)
    ? "–"
    : classroom.meanHybrid.toFixed(1);

  document.getElementById("classroom-sus-interpretation").textContent = isNaN(
    classroom.meanSus
  )
    ? ""
    : interpretSus(classroom.meanSus);
  document.getElementById("classroom-h-interpretation").textContent = isNaN(
    classroom.meanH
  )
    ? ""
    : interpretHeuristics(classroom.meanH);
  document.getElementById("classroom-hybrid-interpretation").textContent =
    isNaN(classroom.meanHybrid)
      ? ""
      : interpretHybrid(moodle.meanHybrid, hybridStats);

  // --- Порівняльний бар-чарт SUS / H / Hybrid ---
  const ctx = document.getElementById("comparison-chart").getContext("2d");
  const labels = platforms;
  const susData = labels.map((p) => avgByPlatform[p].meanSus);
  const hData = labels.map((p) => avgByPlatform[p].meanH * 20); // 1–5 -> 0–100
  const hybridData = labels.map((p) => avgByPlatform[p].meanHybrid);

  if (comparisonChart) comparisonChart.destroy();
  comparisonChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "SUS (0–100)",
          data: susData,
          backgroundColor: "rgba(54, 162, 235, 0.7)",
        },
        {
          label: "Евристичний індекс H*20, (0–100)",
          data: hData,
          backgroundColor: "rgba(255, 206, 86, 0.7)",
        },
        {
          label: "Hybrid (0–100)",
          data: hybridData,
          backgroundColor: "rgba(75, 192, 192, 0.7)",
        },
      ],
    },
    options: {
      responsive: true,
      scales: {
        y: { beginAtZero: true, max: 100 },
      },
    },
  });

  // --- СЕРЕДНІ ПО ПИТАННЯХ ДЛЯ MOODLE ТА CLASSROOM (БЕЗ HYBRID) ---

  // спочатку розділяємо відповіді по платформах
  const moodleRows = [];
  const classroomRows = [];

  data.forEach((row, i) => {
    const platform = (meta[i][2] || "").toLowerCase();
    if (platform.includes("moodle")) {
      moodleRows.push(row); // q1..q20
    } else if (platform.includes("classroom")) {
      classroomRows.push(row); // q1..q20
    }
  });

  // функція для розрахунку середніх по питаннях
  function calcItemMeans(rows) {
    if (!rows.length) {
      return {
        susMeans: Array(10).fill(0),
        heurMeans: Array(10).fill(0),
      };
    }
    const n = rows.length;
    const susSums = Array(10).fill(0); // q1..q10
    const heurSums = Array(10).fill(0); // q11..q20

    rows.forEach((row) => {
      for (let i = 0; i < 10; i++) {
        susSums[i] += row[i]; // q1..q10
      }
      for (let i = 0; i < 10; i++) {
        heurSums[i] += row[10 + i]; // q11..q20
      }
    });

    return {
      susMeans: susSums.map((s) => s / n), // 1–5
      heurMeans: heurSums.map((s) => s / n), // 1–5
    };
  }

  const moodleItems = calcItemMeans(moodleRows);
  const classroomItems = calcItemMeans(classroomRows);

  // мітки питань
  const susItemLabels = Array.from({ length: 10 }, (_, i) => `q${i + 1}`);
  const heurItemLabels = Array.from({ length: 10 }, (_, i) => `q${i + 11}`);
  // ---- ГРАФІК: SUS q1–q10 – Moodle vs Classroom ----
  const susCtx = document
    .getElementById("sus-items-moodle-classroom-chart")
    .getContext("2d");

  if (susItemsMoodleClassroomChart) susItemsMoodleClassroomChart.destroy();

  susItemsMoodleClassroomChart = new Chart(susCtx, {
    type: "bar",
    data: {
      labels: susItemLabels,
      datasets: [
        {
          label: "Moodle (1–5)",
          data: moodleItems.susMeans,
          backgroundColor: "rgba(54, 162, 235, 0.7)",
        },
        {
          label: "Classroom (1–5)",
          data: classroomItems.susMeans,
          backgroundColor: "rgba(255, 159, 64, 0.7)",
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      scales: {
        x: {
          beginAtZero: true,
          max: 5,
          ticks: { stepSize: 1 },
          title: { display: true, text: "Середній бал за питанням (1–5)" },
        },
      },
    },
  });

  // ---- ГРАФІК: Heuristics q11–q20 – Moodle vs Classroom ----
  const heurCtx = document
    .getElementById("heur-items-moodle-classroom-chart")
    .getContext("2d");

  if (heurItemsMoodleClassroomChart) heurItemsMoodleClassroomChart.destroy();

  heurItemsMoodleClassroomChart = new Chart(heurCtx, {
    type: "bar",
    data: {
      labels: heurItemLabels,
      datasets: [
        {
          label: "Moodle (1–5)",
          data: moodleItems.heurMeans,
          backgroundColor: "rgba(75, 192, 192, 0.7)",
        },
        {
          label: "Classroom (1–5)",
          data: classroomItems.heurMeans,
          backgroundColor: "rgba(153, 102, 255, 0.7)",
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      scales: {
        x: {
          beginAtZero: true,
          max: 5,
          ticks: { stepSize: 1 },
          title: { display: true, text: "Середній бал за питанням (1–5)" },
        },
      },
    },
  });

  // ВСЕРЕДИНІ buildDashboard, ПІСЛЯ ФОРМУВАННЯ respondents
  if (!susHybridClassTableBody) {
    susHybridClassTableBody = document.getElementById(
      "sus-hybrid-class-table-body"
    );
  }

  if (!susHybridClassTableBody) {
    susHybridClassTableBody = document.getElementById(
      "sus-hybrid-class-table-body"
    );
  }

  // --- КЛАСИФІКАЦІЯ РЕСПОНДЕНТІВ ЗА РІВНЕМ SUS ТА HYBRID ---
  // SUS: класичний поріг 68 (нижче / вище середнього рівня юзабіліті)
  const SUS_LOW_THRESHOLD = 68;

  // Hybrid: інтервали на основі mean ± SD
  // hybridStats потрібно обчислити раніше за допомогою computeHybridStats(respondents)
  const HYBRID_LOW_THRESHOLD = hybridStats.lowThreshold; // mean - SD
  const HYBRID_HIGH_THRESHOLD = hybridStats.highThreshold; // mean + SD;

  // Лічильники для 4 комірок
  let susHigh_hybridHigh = 0;
  let susHigh_hybridLow = 0;
  let susLow_hybridHigh = 0;
  let susLow_hybridLow = 0;

  respondents.forEach((r) => {
    const susHigh = r.sus >= SUS_LOW_THRESHOLD;

    // "Hybrid_high" = не нижче середнього − σ
    const hybridHigh = r.hybrid >= HYBRID_LOW_THRESHOLD;

    if (susHigh && hybridHigh) {
      susHigh_hybridHigh++;
    } else if (susHigh && !hybridHigh) {
      susHigh_hybridLow++;
    } else if (!susHigh && hybridHigh) {
      susLow_hybridHigh++;
    } else {
      susLow_hybridLow++;
    }
  });

  const totalResp = respondents.length || 1;

  // Формуємо рядки таблиці
  const rows = [
    {
      label: `SUS_високий (≥${SUS_LOW_THRESHOLD}) & Hybrid_не-низький (≥${HYBRID_LOW_THRESHOLD.toFixed(
        1
      )})`,
      count: susHigh_hybridHigh,
    },
    {
      label: `SUS_високий (≥${SUS_LOW_THRESHOLD}) & Hybrid_низький (<${HYBRID_LOW_THRESHOLD.toFixed(
        1
      )})`,
      count: susHigh_hybridLow,
    },
    {
      label: `SUS_низький (<${SUS_LOW_THRESHOLD}) & Hybrid_не-низький (≥${HYBRID_LOW_THRESHOLD.toFixed(
        1
      )})`,
      count: susLow_hybridHigh,
    },
    {
      label: `SUS_низький (<${SUS_LOW_THRESHOLD}) & Hybrid_низький (<${HYBRID_LOW_THRESHOLD.toFixed(
        1
      )})`,
      count: susLow_hybridLow,
    },
  ];

  susHybridClassTableBody.innerHTML = "";
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    const pct = (row.count / totalResp) * 100;
    tr.innerHTML = `
    <td>${row.label}</td>
    <td>${row.count}</td>
    <td>${pct.toFixed(1)}</td>
  `;
    susHybridClassTableBody.appendChild(tr);
  });

  // Показуємо дашборд
  document.getElementById("upload-section").classList.add("hidden");
  document.getElementById("dashboard-section").classList.remove("hidden");
}

// ---------- FILE UPLOAD / DRAG & DROP ----------
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");

dropZone.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) handleFile(file);
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

function handleFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const text = e.target.result;
    const paresData = parseCsv(text);
    buildDashboard(paresData);
  };
  reader.readAsText(file);
}

// auto load sample data on page load
window.addEventListener("load", (e) => {
  dropZone.classList.remove("dragover");
  fetch("http://localhost:3000/public/sample_data.csv")
    .then((response) => response.text())
    .then((text) => {
      const paresData = parseCsv(text);
      buildDashboard(paresData);
    });
});
