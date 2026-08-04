declare global {
  interface Window {
    twttr?: {
      widgets: {
        load: () => void;
      };
    };
  }
}

import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as d3 from "d3";
import "./style.css";
import { backgroundImagePath, TimelineItem } from "./data/timeline1";
import { getAccountFromUrl } from "./lib/url";

const dotRadius = 13;
const dotGap = 36;
const margin = { top: 40, right: 40, bottom: 40, left: 240 };
const tooltipMargin = { x: 30, y: 60 };
const minHeight = 600;
const width = 800;
const rowHeight = 80;
const workOutlinePadding = { x: 14, y: 8 };

const useTimelineData = (url: string) => {
  const [data, setData] = useState<TimelineItem[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(url);
        const result = await response.json();
        setData(result);
      } catch (error) {
        console.error("Error fetching data from local JSON:", error);
      }
    };
    fetchData();
  }, [url]);

  return data;
};

const useTwitterWidget = (reloadTrigger: any) => {
  // 初回スクリプト読み込み
  useEffect(() => {
    if (window.twttr) {
      window.twttr.widgets.load();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://platform.twitter.com/widgets.js";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  // トリガー（hoveredIdなど）変更時の再ロード処理
  useEffect(() => {
    if (window.twttr) {
      window.twttr.widgets.load();
    }
  }, [reloadTrigger]);
};

const drawTimeline = (
  svgElement: SVGSVGElement,
  timelineData: TimelineItem[],
  onHover: (id: number | null, pos: { x: number; y: number } | null) => void
) => {
  if (timelineData.length === 0) return;

  const svg = d3.select(svgElement);
  svg.selectAll("*").remove(); // 初期化

  const defs = svg.append("defs");

  const years = Array.from(
    new Set(timelineData.map((d) => d.date.slice(0, 4)))
  ).sort();

  const yScale = d3
    .scalePoint<string>()
    .domain(years)
    .range([margin.top, minHeight - margin.bottom])
    .padding(0.5);

  svg
    .append("g")
    .attr("transform", `translate(${margin.left / 2},0)`)
    .call(d3.axisLeft(yScale).tickSize(0).tickPadding(16))
    .call((g) => g.selectAll(".domain").remove());

  svg
    .append("line")
    .attr("class", "verticalLine")
    .attr("x1", margin.left - dotGap)
    .attr("x2", margin.left - dotGap)
    .attr("y1", margin.top)
    .attr("y2", minHeight - margin.bottom)
    .attr("stroke", "#fff")
    .attr("stroke-width", 6)
    .attr("opacity", 0.85);

  const groupedByYear = d3.group(timelineData, (d) => d.date.slice(0, 4));
  const groupedByYearAndWork = new Map<string, Map<string, TimelineItem[]>>();
  groupedByYear.forEach((items, year) => {
    const workMap = d3.group(items, (d) => d.work);
    groupedByYearAndWork.set(year, workMap);
  });

  let totalRows = 0;
  groupedByYearAndWork.forEach((workMap) => {
    workMap.forEach((items) => {
      const maxDotsPerLine = Math.floor((width - margin.left) / dotGap);
      totalRows += Math.ceil(items.length / maxDotsPerLine);
    });
  });

  const dynamicHeight = totalRows * rowHeight + margin.top + margin.bottom;
  const height = Math.max(minHeight, dynamicHeight);

  svg.attr("height", height);

  const yScaleMulti = d3
    .scalePoint<string>()
    .domain(
      Array.from(groupedByYearAndWork.entries()).reduce<string[]>(
        (acc, [year, workMap]) => {
          workMap.forEach((_, work) => acc.push(`${year}-${work}`));
          return acc;
        },
        []
      )
    )
    .range([margin.top, height - margin.bottom])
    .padding(0.5);

  svg.select(".verticalLine").attr("y2", height - margin.bottom);

  const accounts = new Set(
    timelineData
      .map((item) => getAccountFromUrl(item.url))
      .filter((x): x is string => !!x)
  );
  
  accounts.forEach((account) => {
    const patternId = `node-bg-${account}`;
    defs
      .append("pattern")
      .attr("id", patternId)
      .attr("patternUnits", "objectBoundingBox")
      .attr("width", 1)
      .attr("height", 1)
      .append("image")
      .attr("xlink:href", (backgroundImagePath as { [key: string]: string })[account])
      .attr("width", dotRadius * 2)
      .attr("height", dotRadius * 2)
      .attr("x", 0)
      .attr("y", 0);
  });

  // 要素の描画
  groupedByYearAndWork.forEach((workMap, year) => {
    workMap.forEach((items, work) => {
      const y = yScaleMulti(`${year}-${work}`)!;
      const maxDotsPerLine = Math.floor((width - margin.left) / dotGap);
      const lineCount = Math.ceil(items.length / maxDotsPerLine);

      // 枠線の描画
      for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
        const lineItems = items.slice(
          lineIndex * maxDotsPerLine,
          (lineIndex + 1) * maxDotsPerLine
        );
        if (lineItems.length === 0) continue;

        const yLine = y + lineIndex * (dotRadius * 2 + 10);
        const xMin = margin.left;
        const xMax = margin.left + (lineItems.length - 1) * dotGap;

        const outlineX = xMin - dotRadius - workOutlinePadding.x;
        const outlineY = yLine - dotRadius - workOutlinePadding.y;
        const outlineHeight = dotRadius * 2 + workOutlinePadding.y * 2;
        const outlineWidth = xMax - xMin + dotRadius * 2 + workOutlinePadding.x * 2;
        const pillRadius = outlineHeight / 2;

        svg
          .append("rect")
          .attr("class", "work-outline")
          .attr("x", outlineX)
          .attr("y", outlineY)
          .attr("width", outlineWidth)
          .attr("height", outlineHeight)
          .attr("rx", pillRadius)
          .attr("ry", pillRadius)
          .attr("fill", "rgba(255,255,255,0.1)")
          .attr("stroke", "rgba(255,255,255,0.5)")
          .attr("stroke-width", 1.5)
          .attr("pointer-events", "none");
      }

      // ドット描画（改行対応）
      items.forEach((item, i) => {
        const account = getAccountFromUrl(item.url);
        const patternId = `node-bg-${account}`;

        const lineIndex = Math.floor(i / maxDotsPerLine);
        const posInLine = i % maxDotsPerLine;
        const offsetX = posInLine * dotGap;
        const offsetY = lineIndex * (dotRadius * 2 + 10);

        svg
          .append("circle")
          .attr("class", "timeline-dot")
          .attr("cx", margin.left + offsetX)
          .attr("cy", y + offsetY)
          .attr("r", dotRadius)
          .attr("fill", `url(#${patternId})`)
          .attr("stroke", "#fff")
          .attr("stroke-width", 2)
          .style("cursor", "pointer")
          .on("mouseenter", (_event: MouseEvent) => {
            const rect = svgElement.getBoundingClientRect();
            onHover(item.id, {
              x: rect.left + margin.left + offsetX,
              y: rect.top + y + offsetY,
            });
          })
          .on("mouseleave", () => {
            onHover(null, null);
          });
      });

      const labelX = margin.left - dotGap / 2;
      const labelY = y - dotGap;
      svg
        .append("text")
        .attr("class", "work-label")
        .attr("x", labelX)
        .attr("y", labelY)
        .attr("text-anchor", "start")
        .attr("alignment-baseline", "middle")
        .attr("fill", "#fff")
        .attr("font-weight", "bold")
        .text(work);
    });
  });
};

const Timeline: React.FC = () => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  
  const timelineData = useTimelineData('/timeline-data.json');
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  useTwitterWidget(hoveredId);

  useEffect(() => {
    if (svgRef.current) {
      drawTimeline(svgRef.current, timelineData, (id, pos) => {
        setHoveredId(id);
        setHoverPos(pos);
      });
    }
  }, [timelineData]);

  const hoveredData = timelineData.find((d) => d.id === hoveredId);

  return (
    <div style={{ position: "relative", width: width, margin: "0 auto" }}>
      <svg ref={svgRef} width={width} />
      {hoveredData && hoverPos && (
        <div
          className="tooltip"
          style={{
            left: hoverPos.x + tooltipMargin.x,
            top: hoverPos.y - tooltipMargin.y,
          }}
        >
          <blockquote className="twitter-tweet">
            <a href={hoveredData.url}></a>
          </blockquote>
        </div>
      )}
    </div>
  );
};

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<Timeline />);
}
