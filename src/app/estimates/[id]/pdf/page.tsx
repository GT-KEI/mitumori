'use client';
import { ReportOutput } from '@/components/ReportOutput';

export default function PdfPage({ params }: { params: { id: string } }) {
  return <ReportOutput id={params.id} mode="pdf" />;
}
