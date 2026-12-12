'use client';
import { ReportOutput } from '@/components/ReportOutput';

export default function ExcelPage({ params }: { params: { id: string } }) {
  return <ReportOutput id={params.id} mode="excel" />;
}
