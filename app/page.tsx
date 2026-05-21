import Link from "next/link";
import { SectionCard } from "@/components/section-card";
import { SiteShell } from "@/components/site-shell";

const features = [
  {
    href: "/ppt-margin",
    title: "PPT 여백 자동 정렬",
    description: "슬라이드 콘텐츠 bounding box를 기준으로 여백에 맞춰 이동하거나 축소합니다."
  },
  {
    href: "/ppt-spellcheck",
    title: "PPT 오탈자 체크",
    description: "슬라이드별 텍스트를 추출하고, MVP 수준의 의심 단어 표시 UI를 제공합니다."
  },
  {
    href: "/dart-report",
    title: "DART 사업보고서/재무정보",
    description: "회사 검색, 재무제표 요약, 사업보고서 원문 다운로드까지 한 화면에서 처리합니다."
  }
];

export default function HomePage() {
  return (
    <SiteShell
      title="문서 정리와 공시 조회를 한 번에"
      description="ReportKit은 PPT 레이아웃 정리, 텍스트 검토, OpenDART 재무조회 흐름을 MVP로 묶은 업무용 웹앱입니다."
    >
      <div className="grid gap-6 md:grid-cols-3">
        {features.map((feature) => (
          <Link key={feature.href} href={feature.href} className="block">
            <SectionCard title={feature.title} description={feature.description}>
              <div className="flex items-center justify-between text-sm font-medium text-ember">
                <span>바로 이동</span>
                <span>→</span>
              </div>
            </SectionCard>
          </Link>
        ))}
      </div>
    </SiteShell>
  );
}
