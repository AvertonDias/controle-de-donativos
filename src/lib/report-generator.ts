
'use client';

import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { LedgerEntry } from './ledger-store';
import { UserSettings } from './settings-store';
import { JwDonateData } from './jw-donate-store';

function buildMonthlyReportPdf(
  entries: LedgerEntry[], 
  selectedMonth: Date, 
  settings: UserSettings,
  isDraft: boolean = false
): jsPDF {
  const doc = new jsPDF();
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  
  // Se houver recibos pendentes, garante que o relatório é tratado como rascunho
  const hasPending = entries.some(e => e.status === 'pending');
  const shouldRenderDraft = isDraft || hasPending;

  // Configuração de Estilo
  const primaryColor = [74, 58, 255]; // Roxo do tema

  // Alerta superior se for rascunho
  if (shouldRenderDraft) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(220, 38, 38);
    doc.text('DOCUMENTO PROVISÓRIO • RASCUNHO (HÁ RECIBOS PENDENTES DE CONFIRMAÇÃO)', 105, 8, { align: 'center' });
  }

  // Título e Cabeçalho
  doc.setFontSize(22);
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.text('Conferência dos recibos', 14, 20);
  
  doc.setFontSize(14);
  doc.setTextColor(100, 100, 100);
  const formattedCong = settings.congregationName
    ? (settings.congregationName.toLowerCase().startsWith('congregação')
        ? settings.congregationName
        : `Congregação ${settings.congregationName}`)
    : '';
  const titleSub = formattedCong
    ? `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} • ${formattedCong}`
    : `${monthName.charAt(0).toUpperCase() + monthName.slice(1)}`;
  doc.text(titleSub, 14, 30);
  
  doc.setFontSize(10);
  doc.text(`Secretário: ${settings.secretaryName || "____________________"}`, 14, 36);
  doc.text(`Servo de Contas: ${settings.accountsServantName || "____________________"}`, 14, 42);
  doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}${shouldRenderDraft ? ' [RASCUNHO]' : ''}`, 14, 48);

  // Espaço para assinaturas
  doc.text('__________________________', 35, 75);
  doc.text('Assinatura Secretário', 60, 80, { align: 'center' } as any);
  doc.text('__________________________', 120, 75);
  doc.text('Assinatura Servo de Contas', 145, 80, { align: 'center' } as any);

  // Totais Resumidos
  const totals = entries.reduce((acc, curr) => ({
    worldwide: acc.worldwide + curr.worldwideWork,
    congregation: acc.congregation + curr.congregation,
    total: acc.total + curr.dailySum
  }), { worldwide: 0, congregation: 0, total: 0 });

  doc.setFillColor(245, 245, 255);
  doc.rect(14, 90, 182, 25, 'F');
  
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(`RESUMO DO PERÍODO`, 18, 96);
  
  doc.setFontSize(11);
  doc.text(`Obra Mundial: R$ ${totals.worldwide.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 18, 104);
  doc.text(`Congregação: R$ ${totals.congregation.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 75, 104);
  
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.text(`TOTAL GERAL: R$ ${totals.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 135, 104);
  doc.setFont('helvetica', 'normal');

  // Tabela de Detalhes
  const tableData = entries
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(entry => {
      // Formata a assinatura do recibo (Preenchido por / Conferido por)
      let signersInfo = '';
      if (entry.filledBy && entry.checkedBy) {
        signersInfo = `Preenchido por: ${entry.filledBy}\nConferido por: ${entry.checkedBy}`;
      } else if (entry.filledBy) {
        signersInfo = `Preenchido por: ${entry.filledBy}`;
      } else if (entry.checkedBy) {
        signersInfo = `Conferido por: ${entry.checkedBy}`;
      } else {
        signersInfo = '-';
      }

      let obsInfo = entry.observations || '-';
      if (entry.status === 'pending') {
        obsInfo = `${entry.observations ? `${entry.observations} ` : ''}[Pendente de aprovação]`;
      }

      return [
        format(parseISO(entry.date), "dd/MM (eee)", { locale: ptBR }),
        `R$ ${entry.worldwideWork.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        `R$ ${entry.congregation.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        `R$ ${entry.dailySum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        signersInfo,
        obsInfo
      ];
    });

  (doc as any).autoTable({
    startY: 125,
    head: [['Data', 'Obra Mundial', 'Congregação', 'Total Dia', 'Assinaturas do Recibo', 'Observações']],
    body: tableData,
    headStyles: { 
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250]
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 26, halign: 'right' },
      2: { cellWidth: 26, halign: 'right' },
      3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 46 }, // Coluna dedicada para Preenchido por e Conferido por
      5: { cellWidth: 'auto' } // Observações
    },
    margin: { top: 125 },
    theme: 'grid'
  });

  // Footer com número de páginas e Marca D'Água de Rascunho em todas as páginas
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    // Marca d'água RASCUNHO caso haja pendências
    if (shouldRenderDraft) {
      if (typeof (doc as any).saveGraphicsState === 'function') {
        try {
          (doc as any).saveGraphicsState();
          if ((doc as any).GState) {
            (doc as any).setGState(new (doc as any).GState({ opacity: 0.16 }));
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(62);
          doc.setTextColor(220, 38, 38);
          doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
          (doc as any).restoreGraphicsState();
        } catch {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(62);
          doc.setTextColor(245, 215, 215);
          doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
        }
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(62);
        doc.setTextColor(245, 215, 215);
        doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Página ${i} de ${pageCount} - Controle de Donativos${shouldRenderDraft ? ' [RASCUNHO]' : ''}`, 
      14, 
      doc.internal.pageSize.height - 10
    );
  }

  return doc;
}

export function generateAndOpenMonthlyReport(
  entries: LedgerEntry[], 
  selectedMonth: Date, 
  settings: UserSettings,
  isDraft: boolean = false
) {
  const doc = buildMonthlyReportPdf(entries, selectedMonth, settings, isDraft);
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const pdfOutput = doc.output('blob');
  const fileName = `Relatorio-Donativos-${monthName.replace(/ /g, '-')}${isDraft ? '-RASCUNHO' : ''}.pdf`;

  try {
    const pdfUrl = URL.createObjectURL(pdfOutput);
    const newWindow = window.open(pdfUrl, '_blank');
    
    // Se o bloqueador de popups impedir a abertura, fazemos o download automático
    if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
      doc.save(fileName);
    }
  } catch (err) {
    console.error('Erro ao abrir PDF, baixando como alternativa:', err);
    doc.save(fileName);
  }
}

export function generateAndDownloadMonthlyReport(
  entries: LedgerEntry[], 
  selectedMonth: Date, 
  settings: UserSettings,
  isDraft: boolean = false
) {
  const doc = buildMonthlyReportPdf(entries, selectedMonth, settings, isDraft);
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const fileName = `Relatorio-Donativos-${monthName.replace(/ /g, '-')}${isDraft ? '-RASCUNHO' : ''}.pdf`;
  doc.save(fileName);
}

export async function generateAndShareMonthlyReport(
  entries: LedgerEntry[], 
  selectedMonth: Date, 
  settings: UserSettings,
  isDraft: boolean = false
) {
  const doc = buildMonthlyReportPdf(entries, selectedMonth, settings, isDraft);
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const pdfOutput = doc.output('blob');
  const fileName = `Relatorio-Donativos-${monthName.replace(/ /g, '-')}${isDraft ? '-RASCUNHO' : ''}.pdf`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      const file = new File([pdfOutput], fileName, { type: 'application/pdf' });
      
      await navigator.share({
        files: [file],
        title: `Conferência dos recibos - ${monthName}${isDraft ? ' (Rascunho)' : ''}`,
        text: `Relatório detalhado de donativos de ${monthName}${isDraft ? ' (Versão Rascunho - com recibos pendentes)' : ''}.`,
      });
      return;
    } catch (err) {
      console.log('Compartilhamento cancelado ou não suportado:', err);
    }
  }

  // Fallback para download caso o compartilhamento falhe ou não exista
  doc.save(fileName);
}

export function buildJwDonateReportPdf(
  jwData: JwDonateData,
  selectedMonth: Date,
  settings: UserSettings,
  isDraft: boolean = false
): jsPDF {
  const doc = new jsPDF();
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  
  const primaryColor = [74, 58, 255]; // Roxo do tema

  if (isDraft) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(220, 38, 38);
    doc.text('DOCUMENTO PROVISÓRIO • RASCUNHO (HÁ RECIBOS PENDENTES DE CONFIRMAÇÃO)', 105, 8, { align: 'center' });
  }

  // Título e Cabeçalho
  doc.setFontSize(20);
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.text('Demonstrativo donate.jw.org', 14, 20);
  
  doc.setFontSize(13);
  doc.setTextColor(100, 100, 100);
  const formattedCong = settings.congregationName
    ? (settings.congregationName.toLowerCase().startsWith('congregação')
        ? settings.congregationName
        : `Congregação ${settings.congregationName}`)
    : '';
  const titleSub = formattedCong
    ? `Donativos Eletrônicos • ${monthName.charAt(0).toUpperCase() + monthName.slice(1)} • ${formattedCong}`
    : `Donativos Eletrônicos • ${monthName.charAt(0).toUpperCase() + monthName.slice(1)}`;
  doc.text(titleSub, 14, 29);
  
  doc.setFontSize(10);
  doc.text(`Secretário: ${settings.secretaryName || "____________________"}`, 14, 37);
  doc.text(`Servo de Contas: ${settings.accountsServantName || "____________________"}`, 14, 43);
  doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}${isDraft ? ' [RASCUNHO]' : ''}`, 14, 49);

  // Espaço para assinaturas
  doc.text('__________________________', 35, 75);
  doc.text('Assinatura Secretário', 60, 80, { align: 'center' } as any);
  doc.text('__________________________', 120, 75);
  doc.text('Assinatura Servo de Contas', 145, 80, { align: 'center' } as any);

  // Tabela com Saldo Anterior, Donativo Recebido no Mês, Retiradas e Saldo Total
  const previousBalance = jwData.previousBalance || 0;
  const monthlyAmount = jwData.monthlyAmount || 0;
  const withdrawalAmount = jwData.withdrawalAmount || 0;
  const totalBalance = previousBalance + monthlyAmount - withdrawalAmount;

  const tableData = [
    ['Saldo Anterior trazido do donate.jw.org', `R$ ${previousBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
    ['Donativos Recebidos no Mês (Entrada +)', `+ R$ ${monthlyAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
    ['Retiradas / Valores Solicitados no Mês (Saída -)', `- R$ ${withdrawalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
    ['SALDO TOTAL FINAL (JW DONATE)', `R$ ${totalBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`],
  ];

  (doc as any).autoTable({
    startY: 95,
    head: [['Descrição / Categoria', 'Valor (R$)']],
    body: tableData,
    headStyles: { 
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: 'bold'
    },
    alternateRowStyles: {
      fillColor: [250, 250, 255]
    },
    columnStyles: {
      0: { cellWidth: 120, fontStyle: 'bold' },
      1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' }
    },
    theme: 'grid'
  });

  let notesY = (doc as any).lastAutoTable?.finalY || 135;

  if (jwData.notes && jwData.notes.trim()) {
    notesY += 10;
    doc.setFontSize(10);
    doc.setTextColor(50, 50, 50);
    doc.setFont('helvetica', 'bold');
    doc.text('Notas do Donativo do Mês:', 14, notesY);
    doc.setFont('helvetica', 'normal');
    doc.text(jwData.notes, 14, notesY + 6);
    notesY += 8;
  }

  if (jwData.withdrawalNotes && jwData.withdrawalNotes.trim()) {
    notesY += 10;
    doc.setFontSize(10);
    doc.setTextColor(180, 40, 40);
    doc.setFont('helvetica', 'bold');
    doc.text('Motivo / Destino da Retirada:', 14, notesY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(50, 50, 50);
    doc.text(jwData.withdrawalNotes, 14, notesY + 6);
  }

  // Footer com número de páginas e Marca D'Água se for rascunho
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    if (isDraft) {
      if (typeof (doc as any).saveGraphicsState === 'function') {
        try {
          (doc as any).saveGraphicsState();
          if ((doc as any).GState) {
            (doc as any).setGState(new (doc as any).GState({ opacity: 0.16 }));
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(62);
          doc.setTextColor(220, 38, 38);
          doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
          (doc as any).restoreGraphicsState();
        } catch {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(62);
          doc.setTextColor(245, 215, 215);
          doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
        }
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(62);
        doc.setTextColor(245, 215, 215);
        doc.text('RASCUNHO', 105, 150, { angle: 45, align: 'center' });
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Página ${i} de ${pageCount} - Relatório donate.jw.org${isDraft ? ' [RASCUNHO]' : ''}`, 
      14, 
      doc.internal.pageSize.height - 10
    );
  }

  return doc;
}

export function generateAndOpenJwDonateReport(
  jwData: JwDonateData,
  selectedMonth: Date,
  settings: UserSettings,
  isDraft: boolean = false
) {
  const doc = buildJwDonateReportPdf(jwData, selectedMonth, settings, isDraft);
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const pdfOutput = doc.output('blob');
  const fileName = `Relatorio-JW-Donate-${monthName.replace(/ /g, '-')}${isDraft ? '-RASCUNHO' : ''}.pdf`;

  try {
    const pdfUrl = URL.createObjectURL(pdfOutput);
    const newWindow = window.open(pdfUrl, '_blank');
    
    if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
      doc.save(fileName);
    }
  } catch (err) {
    console.error('Erro ao abrir PDF, baixando como alternativa:', err);
    doc.save(fileName);
  }
}

export function generateAndDownloadJwDonateReport(
  jwData: JwDonateData,
  selectedMonth: Date,
  settings: UserSettings,
  isDraft: boolean = false
) {
  const doc = buildJwDonateReportPdf(jwData, selectedMonth, settings, isDraft);
  const monthName = format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR });
  const fileName = `Relatorio-JW-Donate-${monthName.replace(/ /g, '-')}${isDraft ? '-RASCUNHO' : ''}.pdf`;
  doc.save(fileName);
}

export interface ElectronicTransferAnnualPdfRow {
  monthLabel: string;
  monthlyAmount: number;
  notes?: string;
  hasRecord: boolean;
}

export function buildElectronicTransfersReportPdf(
  annualRows: ElectronicTransferAnnualPdfRow[],
  year: number,
  settings: UserSettings
): jsPDF {
  const doc = new jsPDF();
  const primaryColor = [13, 148, 136]; // Teal/Emerald theme for electronic transfers

  doc.setFontSize(19);
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.text('Demonstrativo Anual de Transferências Eletrônicas', 14, 20);

  doc.setFontSize(12);
  doc.setTextColor(100, 100, 100);
  const formattedCong = settings.congregationName
    ? (settings.congregationName.toLowerCase().startsWith('congregação')
        ? settings.congregationName
        : `Congregação ${settings.congregationName}`)
    : '';
  const titleSub = formattedCong
    ? `PIX e Transferências Bancárias • Ano ${year} • ${formattedCong}`
    : `PIX e Transferências Bancárias • Ano ${year}`;
  doc.text(titleSub, 14, 28.5);

  doc.setFontSize(10);
  doc.text(`Secretário: ${settings.secretaryName || "____________________"}`, 14, 36.5);
  doc.text(`Servo de Contas: ${settings.accountsServantName || "____________________"}`, 14, 42.5);
  doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}`, 14, 48.5);

  doc.text('__________________________', 35, 70);
  doc.text('Assinatura Secretário', 60, 75, { align: 'center' } as any);
  doc.text('__________________________', 120, 70);
  doc.text('Assinatura Servo de Contas', 145, 75, { align: 'center' } as any);

  const annualTotal = annualRows.reduce((acc, r) => acc + (r.monthlyAmount || 0), 0);
  const registeredCount = annualRows.filter((r) => r.hasRecord && r.monthlyAmount > 0).length;

  doc.setFillColor(240, 253, 250);
  doc.rect(14, 83, 182, 20, 'F');

  doc.setFontSize(9.5);
  doc.setTextColor(50, 50, 50);
  doc.text(`RESUMO ANUAL • ${year}`, 18, 90);

  doc.setFontSize(10);
  doc.text(`Meses com registro: ${registeredCount} de ${annualRows.length || 12}`, 18, 98);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.setFontSize(11.5);
  doc.text(
    `TOTAL ANUAL (${year}): R$ ${annualTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    192,
    98,
    { align: 'right' } as any
  );
  doc.setFont('helvetica', 'normal');

  const tableBody = annualRows.map((row) => [
    row.monthLabel.charAt(0).toUpperCase() + row.monthLabel.slice(1),
    row.hasRecord && row.monthlyAmount > 0 ? 'Registrado' : 'Sem lançamento',
    row.notes?.trim() || '-',
    `R$ ${(row.monthlyAmount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
  ]);

  tableBody.push([
    `TOTAL ANUAL (${year})`,
    `${registeredCount} meses`,
    '',
    `R$ ${annualTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
  ]);

  (doc as any).autoTable({
    startY: 110,
    head: [['Mês', 'Status', 'Observações', 'Valor do Mês (R$)']],
    body: tableBody,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold' },
      1: { cellWidth: 32 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 38, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (cellData: any) => {
      if (cellData.row.index === tableBody.length - 1) {
        cellData.cell.styles.fontStyle = 'bold';
        cellData.cell.styles.fillColor = [204, 251, 241];
        cellData.cell.styles.textColor = [17, 94, 89];
      }
    },
    theme: 'grid',
  });

  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Página ${i} de ${pageCount} - Relatório Anual de Transferências Eletrônicas (${year})`,
      14,
      doc.internal.pageSize.height - 10
    );
  }

  return doc;
}

export function generateAndOpenElectronicTransfersReport(
  annualRows: ElectronicTransferAnnualPdfRow[],
  year: number,
  settings: UserSettings
) {
  const doc = buildElectronicTransfersReportPdf(annualRows, year, settings);
  const pdfOutput = doc.output('blob');
  const fileName = `Relatorio-Anual-Transferencias-Eletronicas-${year}.pdf`;

  try {
    const pdfUrl = URL.createObjectURL(pdfOutput);
    const newWindow = window.open(pdfUrl, '_blank');
    if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
      doc.save(fileName);
    }
  } catch (err) {
    console.error('Erro ao abrir PDF, baixando como alternativa:', err);
    doc.save(fileName);
  }
}

export function generateAndDownloadElectronicTransfersReport(
  annualRows: ElectronicTransferAnnualPdfRow[],
  year: number,
  settings: UserSettings
) {
  const doc = buildElectronicTransfersReportPdf(annualRows, year, settings);
  const fileName = `Relatorio-Anual-Transferencias-Eletronicas-${year}.pdf`;
  doc.save(fileName);
}

export interface AnnualSummaryPdfRow {
  monthLabel: string;
  worldwideWork: number;
  congregation: number;
  jwDonate: number;
  electronicTransfers: number;
  total: number;
}

export function buildAnnualSummaryReportPdf(
  rows: AnnualSummaryPdfRow[],
  year: number,
  settings: UserSettings
): jsPDF {
  const doc = new jsPDF();
  const primaryColor = [74, 58, 255]; // Roxo do tema

  const formatBrl = (val: number) =>
    `R$ ${(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

  doc.setFontSize(20);
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.text('Resumo Anual de Donativos', 14, 20);

  doc.setFontSize(12);
  doc.setTextColor(100, 100, 100);
  const formattedCong = settings.congregationName
    ? (settings.congregationName.toLowerCase().startsWith('congregação')
        ? settings.congregationName
        : `Congregação ${settings.congregationName}`)
    : '';
  const titleSub = formattedCong
    ? `Consolidado Anual • Ano ${year} • ${formattedCong}`
    : `Consolidado Anual • Ano ${year}`;
  doc.text(titleSub, 14, 28.5);

  doc.setFontSize(10);
  doc.text(`Secretário: ${settings.secretaryName || "____________________"}`, 14, 36.5);
  doc.text(`Servo de Contas: ${settings.accountsServantName || "____________________"}`, 14, 42.5);
  doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}`, 14, 48.5);

  doc.text('__________________________', 35, 69);
  doc.text('Assinatura Secretário', 60, 74, { align: 'center' } as any);
  doc.text('__________________________', 120, 69);
  doc.text('Assinatura Servo de Contas', 145, 74, { align: 'center' } as any);

  const totals = rows.reduce(
    (acc, r) => ({
      worldwideWork: acc.worldwideWork + (r.worldwideWork || 0),
      congregation: acc.congregation + (r.congregation || 0),
      jwDonate: acc.jwDonate + (r.jwDonate || 0),
      electronicTransfers: acc.electronicTransfers + (r.electronicTransfers || 0),
      total: acc.total + (r.total || 0),
    }),
    { worldwideWork: 0, congregation: 0, jwDonate: 0, electronicTransfers: 0, total: 0 }
  );

  doc.setFillColor(245, 245, 255);
  doc.rect(14, 81, 182, 27, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`RESUMO ANUAL CONSOLIDADO • ${year}`, 18, 88);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(50, 50, 50);
  doc.text(`Obra Mundial (Caixa): ${formatBrl(totals.worldwideWork)}`, 18, 95.5);
  doc.text(`Congregação (Caixa): ${formatBrl(totals.congregation)}`, 105, 95.5);
  doc.text(`donate.jw.org: ${formatBrl(totals.jwDonate)}`, 18, 102);
  doc.text(`Transf. Eletrônicas: ${formatBrl(totals.electronicTransfers)}`, 105, 102);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.setFontSize(11);
  doc.text(
    `TOTAL CONSOLIDADO (${year}): ${formatBrl(totals.total)}`,
    192,
    88,
    { align: 'right' } as any
  );
  doc.setFont('helvetica', 'normal');

  const tableBody = rows.map((r) => [
    r.monthLabel.charAt(0).toUpperCase() + r.monthLabel.slice(1),
    formatBrl(r.worldwideWork),
    formatBrl(r.congregation),
    r.jwDonate > 0 ? formatBrl(r.jwDonate) : '-',
    r.electronicTransfers > 0 ? formatBrl(r.electronicTransfers) : '-',
    formatBrl(r.total),
  ]);

  tableBody.push([
    `TOTAL ANUAL (${year})`,
    formatBrl(totals.worldwideWork),
    formatBrl(totals.congregation),
    formatBrl(totals.jwDonate),
    formatBrl(totals.electronicTransfers),
    formatBrl(totals.total),
  ]);

  (doc as any).autoTable({
    startY: 114,
    head: [[
      'Mês',
      'Obra Mundial (Caixa)',
      'Congregação (Caixa)',
      'donate.jw.org',
      'Transf. Eletrônicas',
      'Total do Mês',
    ]],
    body: tableBody,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 255],
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 32, halign: 'right' },
      2: { cellWidth: 32, halign: 'right' },
      3: { cellWidth: 30, halign: 'right' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (cellData: any) => {
      if (cellData.row.index === tableBody.length - 1) {
        cellData.cell.styles.fontStyle = 'bold';
        cellData.cell.styles.fillColor = [238, 242, 255];
        cellData.cell.styles.textColor = [55, 48, 163];
      }
    },
    theme: 'grid',
  });

  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Página ${i} de ${pageCount} - Resumo Anual de Donativos (${year})`,
      14,
      doc.internal.pageSize.height - 10
    );
  }

  return doc;
}

export function generateAndOpenAnnualSummaryReport(
  rows: AnnualSummaryPdfRow[],
  year: number,
  settings: UserSettings
) {
  const doc = buildAnnualSummaryReportPdf(rows, year, settings);
  const pdfOutput = doc.output('blob');
  const fileName = `Resumo-Anual-Donativos-${year}.pdf`;

  try {
    const pdfUrl = URL.createObjectURL(pdfOutput);
    const newWindow = window.open(pdfUrl, '_blank');
    if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
      doc.save(fileName);
    }
  } catch (err) {
    console.error('Erro ao abrir PDF, baixando como alternativa:', err);
    doc.save(fileName);
  }
}

export function generateAndDownloadAnnualSummaryReport(
  rows: AnnualSummaryPdfRow[],
  year: number,
  settings: UserSettings
) {
  const doc = buildAnnualSummaryReportPdf(rows, year, settings);
  const fileName = `Resumo-Anual-Donativos-${year}.pdf`;
  doc.save(fileName);
}

export interface LimitBalancePdfData {
  referenceYear: string;
  approvalDate: string;
  approvedAmount: number;
  startMonth: string;
  months: Array<{ key: string; label: string }>;
  expenses: Record<string, string>;
  donations: Record<string, string>;
  donationDetails: Record<string, { box: number; donate: number; transfers?: number; total: number }>;
  deductions: { d1: string; d2: string; d3: string };
  adjustmentList: Array<{ id: string; description: string; amount: string; type: "+" | "-" }>;
  serviceCommitteeNotes: string;
  congregationName?: string;
  secretaryName?: string;
  accountsServantName?: string;
}

const parseCurrencyToNumber = (val: string | number | undefined): number => {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;

  const str = String(val).trim();
  if (!str) return 0;

  if (str.includes(",")) {
    const digits = str.replace(/\D/g, "");
    if (!digits) return 0;
    return parseInt(digits, 10) / 100;
  }

  if (/^\d+(\.\d+)?$/.test(str)) {
    return parseFloat(str);
  }

  const digits = str.replace(/\D/g, "");
  if (!digits) return 0;
  return parseInt(digits, 10) / 100;
};

export function generateAndDownloadLimitBalancePdf(data: LimitBalancePdfData) {
  const doc = new jsPDF();
  
  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val || 0);

  // Cálculos matemáticos
  const totalExpensesRaw = data.months.reduce(
    (acc, m) => acc + parseCurrencyToNumber(data.expenses[m.key]),
    0
  );
  const totalDonationsRaw = data.months.reduce(
    (acc, m) => acc + parseCurrencyToNumber(data.donations[m.key]),
    0
  );
  const d1 = parseCurrencyToNumber(data.deductions.d1);
  const d2 = parseCurrencyToNumber(data.deductions.d2);
  const d3 = parseCurrencyToNumber(data.deductions.d3);
  const totalDeductions = d1 + d2 + d3;

  const A = Math.max(0, totalExpensesRaw - totalDeductions);
  const B = data.adjustmentList.reduce((acc, curr) => {
    const val = parseCurrencyToNumber(curr.amount);
    if (isNaN(val)) return acc;
    return curr.type === "-" ? acc - val : acc + val;
  }, 0);
  const C = Math.max(0, (A + B) / 12);
  const minLimit = C * 2;
  const maxLimit = C * 3;

  // Cabeçalho Principal (Aumentado e Elegante)
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text("CÁLCULO E REGISTRO DO SALDO LIMITE DA CONGREGAÇÃO", 14, 15);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text("Instruções para as contas da congregação (S-27b — Parágrafos 8 a 10)", 14, 20.5);

  const formattedCong = data.congregationName
    ? (data.congregationName.toLowerCase().startsWith('congregação')
        ? data.congregationName
        : `Congregação ${data.congregationName}`)
    : '';
  if (formattedCong) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(74, 58, 255);
    doc.text(formattedCong, 14, 25.5);
  }

  // Caixa de Resumo Superior (Aumentada e bem visível)
  const startY = formattedCong ? 28 : 23;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, startY, 182, 17, 1.5, 1.5, "FD");

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "bold");
  doc.text("Ano / Exercício:", 18, startY + 5.5);
  doc.setFont("helvetica", "normal");
  doc.text(data.referenceYear || "—", 47, startY + 5.5);

  doc.setFont("helvetica", "bold");
  doc.text("Data Aprovação:", 105, startY + 5.5);
  doc.setFont("helvetica", "normal");
  let dateFormatted = "—";
  try {
    if (data.approvalDate) {
      dateFormatted = format(parseISO(data.approvalDate), "dd/MM/yyyy");
    }
  } catch {
    dateFormatted = data.approvalDate || "—";
  }
  doc.text(dateFormatted, 133, startY + 5.5);

  doc.setFont("helvetica", "bold");
  doc.text("Faixa Calculada:", 18, startY + 12);
  doc.setFont("helvetica", "normal");
  doc.text(`${formatCurrency(minLimit)} a ${formatCurrency(maxLimit)}`, 47, startY + 12);

  doc.setFont("helvetica", "bold");
  doc.text("Saldo Limite Aprovado:", 105, startY + 12);
  doc.setFont("helvetica", "bold");
  if (data.approvedAmount > 0) {
    doc.setTextColor(16, 185, 129); // emerald
    doc.text(formatCurrency(data.approvedAmount), 142, startY + 12);
  } else {
    doc.setTextColor(217, 119, 6); // amber
    doc.text("Pendente", 142, startY + 12);
  }

  // Tabela 1: Despesas dos 12 meses (Fonte 8pt, CellPadding 1.4pt)
  const tableRows = data.months.map((m) => {
    const expVal = parseCurrencyToNumber(data.expenses[m.key]);
    const donDet = data.donationDetails[m.key];
    const donStr = donDet
      ? `Caixa: ${formatCurrency(donDet.box)} + Donate: ${formatCurrency(donDet.donate)}${typeof donDet.transfers === 'number' ? ` + Transf.: ${formatCurrency(donDet.transfers)}` : ''} = ${formatCurrency(donDet.total)}`
      : data.donations[m.key]
      ? formatCurrency(parseCurrencyToNumber(data.donations[m.key]))
      : "—";

    return [m.label, formatCurrency(expVal), donStr];
  });

  tableRows.push([
    "TOTAL BRUTO DOS 12 MESES:",
    formatCurrency(totalExpensesRaw),
    formatCurrency(totalDonationsRaw),
  ]);

  (doc as any).autoTable({
    startY: startY + 20,
    head: [["Mês/Ano", "Total das Despesas", "Donativos Recebidos (Caixa + Donate + Transf.)"]],
    body: tableRows,
    theme: "grid",
    headStyles: {
      fillColor: [74, 58, 255],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: "bold",
      cellPadding: 1.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 1.35,
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: "bold" },
      1: { cellWidth: 34, halign: "right" },
      2: { halign: "right" },
    },
    didParseCell: (cellData: any) => {
      if (cellData.row.index === tableRows.length - 1) {
        cellData.cell.styles.fontStyle = "bold";
        cellData.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  let currentY = (doc as any).lastAutoTable.finalY + 6;

  // Seção 2: Cálculos A, B e C
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text("2. RESUMO E DETALHAMENTO DOS CÁLCULOS (VALORES A, B e C)", 14, currentY);

  currentY += 3;

  const periodRangeLabel =
    data.months.length > 0
      ? ` (${data.months[0].label} a ${data.months[data.months.length - 1].label})`
      : "";

  const summaryBody: string[][] = [
    [`Soma Bruta das Despesas dos 12 Meses${periodRangeLabel} (S-30)`, formatCurrency(totalExpensesRaw)],
  ];

  if (d1 > 0) {
    summaryBody.push(["(-) Donativo Obra Mundial (excedente)", formatCurrency(d1)]);
  }
  if (d2 > 0) {
    summaryBody.push(["(-) Excedente Transferência Comissão do Salão", formatCurrency(d2)]);
  }
  if (d3 > 0) {
    summaryBody.push(["(-) Pagamento Grandes Despesas Previstas", formatCurrency(d3)]);
  }

  summaryBody.push(["VALOR A (Despesas Regulares Líquidas):", formatCurrency(A)]);

  // Adiciona os itens de ajuste
  data.adjustmentList.forEach((adj, idx) => {
    const val = parseFloat(adj.amount || "0");
    if (adj.description || val > 0) {
      const typeLabel = adj.type === "-" ? "(-) Redução:" : "(+) Aumento:";
      summaryBody.push([
        `Ajuste ${idx + 1}: ${typeLabel} ${adj.description || "Ajuste sem descrição"}`,
        `${adj.type === "-" ? "-" : "+"}${formatCurrency(val)}`,
      ]);
    }
  });

  summaryBody.push(["VALOR B (Total de Ajustes Previstos):", B >= 0 ? `+${formatCurrency(B)}` : formatCurrency(B)]);
  summaryBody.push(["TOTAL AJUSTADO (Valor A + Valor B):", formatCurrency(A + B)]);
  summaryBody.push(["VALOR C (Média Mensal Prevista = Total ÷ 12):", formatCurrency(C)]);
  summaryBody.push([
    "FAIXA RECOMENDADA (2× C a 3× C):",
    `${formatCurrency(minLimit)} a ${formatCurrency(maxLimit)}`,
  ]);

  (doc as any).autoTable({
    startY: currentY,
    body: summaryBody,
    theme: "plain",
    bodyStyles: {
      fontSize: 8.5,
      cellPadding: 1.4,
    },
    columnStyles: {
      0: { cellWidth: 125 },
      1: { halign: "right", fontStyle: "bold" },
    },
    didParseCell: (cellData: any) => {
      const text = cellData.row.raw[0];
      if (
        text.startsWith("VALOR A") ||
        text.startsWith("VALOR B") ||
        text.startsWith("TOTAL AJUSTADO") ||
        text.startsWith("VALOR C") ||
        text.startsWith("FAIXA RECOMENDADA")
      ) {
        cellData.cell.styles.fontStyle = "bold";
        if (text.startsWith("VALOR C") || text.startsWith("FAIXA RECOMENDADA")) {
          cellData.cell.styles.fillColor = [238, 242, 255];
        } else {
          cellData.cell.styles.fillColor = [248, 250, 252];
        }
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 5;

  // Observações (se houver)
  if (data.serviceCommitteeNotes && data.serviceCommitteeNotes.trim()) {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text("3. Observações da Comissão de Serviço / Corpo de Anciãos:", 14, currentY);
    currentY += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    const splitNotes = doc.splitTextToSize(data.serviceCommitteeNotes, 180);
    doc.text(splitNotes, 14, currentY);
    currentY += splitNotes.length * 3.5 + 4;
  }

  // Assinaturas posicionadas na parte inferior da página
  const signatureY = Math.max(currentY + 16, 245);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);

  // Linha 1: Coordenador
  doc.line(16, signatureY, 68, signatureY);
  doc.text("Coordenador do Corpo de Anciãos", 42, signatureY + 4, { align: "center" });
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text("Comissão de Serviço", 42, signatureY + 8, { align: "center" });

  // Linha 2: Secretário
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.line(79, signatureY, 131, signatureY);
  doc.text("Secretário", 105, signatureY + 4, { align: "center" });
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text("Comissão de Serviço", 105, signatureY + 8, { align: "center" });

  // Linha 3: Superintendente de Serviço
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.line(142, signatureY, 194, signatureY);
  doc.text("Superintendente de Serviço", 168, signatureY + 4, { align: "center" });
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text("Comissão de Serviço", 168, signatureY + 8, { align: "center" });

  // Citação S-27b posicionada abaixo dos campos de assinatura
  const quoteY = signatureY + 18;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(100, 100, 100);
  const quoteLine1 =
    '"Um registro do valor aprovado do saldo limite, assinado pela comissão de serviço da congregação, deve ser guardado na pasta de aprovações permanentes."';
  const quoteLine2 = '— S-27b, parágrafo 8.';
  doc.text(quoteLine1, 105, quoteY, { align: "center" });
  doc.text(quoteLine2, 105, quoteY + 4.5, { align: "center" });

  // Rodapé em 1 única página
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(160, 160, 160);
  doc.text(
    "Página 1 de 1 • Formulário de Saldo Limite (S-27b)",
    14,
    290
  );

  const fileName = `Formulario_Saldo_Limite_${data.referenceYear ? data.referenceYear.replace(/\//g, '-') : "S27b"}.pdf`;
  doc.save(fileName);
}
