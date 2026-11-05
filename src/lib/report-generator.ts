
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
