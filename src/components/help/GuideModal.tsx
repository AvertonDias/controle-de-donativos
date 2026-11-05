import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  HelpCircle,
  Calculator,
  ShieldCheck,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  Calendar,
  Layers,
  TrendingUp,
} from "lucide-react";

export function GuideModal() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <div className="bg-gradient-to-r from-indigo-500/10 via-sky-500/10 to-emerald-500/10 border-2 border-indigo-300 hover:border-indigo-500 rounded-xl p-4 shadow-sm transition-all hover:shadow cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-indigo-900 transition-colors">
                  Guia Oficial de Cálculo do Saldo Limite (S-27b)
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                  Instruções Passo a Passo
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Consulte as regras oficiais, deduções permitidas no Valor A, ajustes no Valor B e diretrizes para aprovação dos anciãos.
              </p>
            </div>
          </div>
          <Button
            variant="default"
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm shrink-0 w-full sm:w-auto"
          >
            <HelpCircle className="h-4 w-4 mr-1.5" />
            Abrir Guia de Apoio
          </Button>
        </div>
      </DialogTrigger>

      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto p-6 sm:p-8">
        <DialogHeader className="border-b pb-4">
          <div className="flex items-center gap-2 text-indigo-600 mb-1">
            <BookOpen className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Documento S-27b • Parágrafos 8 a 10 e 43
            </span>
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-bold text-slate-900">
            Como Calcular o Saldo Limite da Congregação
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Guia oficial passo a passo para coletar os dados, realizar as deduções corretas e registrar a aprovação da Comissão de Serviço.
          </p>
        </DialogHeader>

        <div className="space-y-6 pt-4 text-sm text-slate-700 leading-relaxed">
          {/* Seção 1 */}
          <div className="p-4 bg-slate-50 border rounded-lg space-y-2">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              1. O que é o Saldo Limite?
            </h3>
            <p className="text-xs sm:text-sm">
              Segundo o <strong>parágrafo 8 do documento S-27b</strong>, o saldo limite é o valor que a congregação deve manter na conta para:
            </p>
            <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
              <li>Cobrir as despesas mensais regulares de funcionamento;</li>
              <li>Incluir os valores enviados mensalmente à Comissão de Funcionamento do Salão do Reino;</li>
              <li>Manter uma reserva razoável para despesas inesperadas (como reparos de emergência).</li>
            </ul>
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-md mt-2">
              <strong>Frequência e Registro:</strong> O corpo de anciãos deve calcular e aprovar esse valor <strong>pelo menos uma vez por ano</strong> (na mesma época da revisão da resolução para a obra mundial). O registro assinado pela comissão de serviço deve ser guardado na <strong>pasta de aprovações permanentes</strong>.
            </div>
          </div>

          {/* Seção 2 */}
          <div className="p-4 bg-slate-50 border rounded-lg space-y-2">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-600" />
              2. Dados Necessários Antes de Começar
            </h3>
            <ol className="list-decimal pl-5 text-xs sm:text-sm space-y-1.5">
              <li>Os <strong>12 Relatórios Mensais de Contas (S-30)</strong> mais recentes da congregação.</li>
              <li>O campo <em>"Total das despesas da congregação"</em> de cada um desses 12 meses.</li>
              <li>As despesas específicas que precisam ser subtraídas do total (veja abaixo as 3 situações).</li>
              <li>Previsão de aumentos ou reduções nos gastos para o próximo exercício.</li>
              <li>O acordo assinado entre as congregações para saber a cota mensal fixada para o Salão do Reino.</li>
            </ol>
          </div>

          {/* Etapa 1: Valor A */}
          <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-sky-950 flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-700" />
                Etapa 1 — Calcular o Valor A (Despesas Regulares do Ano Anterior)
              </h3>
              <span className="text-xs font-bold bg-sky-200 text-sky-900 px-2 py-0.5 rounded">
                Passo 1
              </span>
            </div>
            <p className="text-xs sm:text-sm text-sky-900">
              <strong>Passo 1.1:</strong> Some os 12 meses do campo <em>"Total das despesas da congregação"</em> do S-30.
            </p>
            <p className="text-xs sm:text-sm text-sky-900 font-semibold">
              <strong>Passo 1.2:</strong> Subtraia SOMENTE as três categorias específicas indicadas no parágrafo 8:
            </p>
            <div className="space-y-2 text-xs">
              <div className="bg-white p-2.5 rounded border border-sky-200">
                <span className="font-bold text-slate-800">1. Donativo para a obra mundial com fundos que sobraram na conta:</span>
                <p className="text-slate-600 mt-0.5">
                  Subtraia apenas se esse donativo excedente estiver somado dentro do campo de despesas do S-30. Não confunda com a resolução mensal regular aprovada pela congregação.
                </p>
              </div>

              <div className="bg-white p-2.5 rounded border border-sky-200">
                <span className="font-bold text-slate-800">2. Transferência à Comissão do Salão que exceda o valor mensal do acordo:</span>
                <p className="text-slate-600 mt-0.5">
                  Subtraia <strong>apenas a parte excedente</strong> (a diferença além do acordo). Se o acordo prevê R$ 500/mês e foram transferidos R$ 700 num mês atípico, deduza apenas os R$ 200 excedentes. Nunca deduza a transferência inteira.
                </p>
              </div>

              <div className="bg-white p-2.5 rounded border border-sky-200">
                <span className="font-bold text-slate-800">3. Pagamento de despesa listada em "Grandes despesas previstas":</span>
                <p className="text-slate-600 mt-0.5">
                  Subtraia os pagamentos efetuados de despesas que já constavam previamente registradas nessa seção específica do formulário S-30.
                </p>
              </div>
            </div>
            <div className="p-2 bg-sky-100/70 border border-sky-300 rounded font-mono text-xs font-bold text-sky-950 text-center">
              Fórmula: Valor A = Total das Despesas dos 12 meses − Dedução 1 − Dedução 2 − Dedução 3
            </div>
          </div>

          {/* Etapa 2: Valor B */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-950 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-amber-700" />
                Etapa 2 — Calcular o Valor B (Ajustes para o Próximo Ano)
              </h3>
              <span className="text-xs font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded">
                Passo 2
              </span>
            </div>
            <p className="text-xs sm:text-sm text-amber-900">
              O Valor B corresponde à soma líquida dos <strong>aumentos e reduções previstos nas despesas regulares de funcionamento</strong> para o próximo ano.
            </p>
            <div className="bg-white p-2.5 rounded border border-amber-200 text-xs text-slate-700 space-y-1">
              <span className="font-bold text-slate-800">Exemplos de ajustes aplicáveis:</span>
              <ul className="list-disc pl-5 space-y-0.5">
                <li>Aumento previsto na tarifa de energia elétrica (+R$ 100/mês = +R$ 1.200 no ano);</li>
                <li>Reajuste de plano de internet ou despesa de limpeza;</li>
                <li>Redução de despesa que deixará de existir (entra como valor negativo: −R$);</li>
                <li>Ajustes ligados a hiperinflação ou desvalorização significativa da moeda, se aplicável.</li>
              </ul>
            </div>
            <div className="p-2 bg-amber-100/70 border border-amber-300 rounded font-mono text-xs font-bold text-amber-950 text-center">
              Fórmula: Valor B = (+ Aumentos Previstos) − (Reduções Previstas)
            </div>
          </div>

          {/* Etapa 3 e 4: Valor C e Faixa */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-emerald-950 flex items-center gap-2">
                <Calculator className="h-4 w-4 text-emerald-700" />
                Etapas 3 e 4 — Calcular o Valor C e a Faixa do Saldo Limite
              </h3>
              <span className="text-xs font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded">
                Passo 3 & 4
              </span>
            </div>
            <div className="space-y-2 text-xs sm:text-sm text-emerald-950">
              <p>
                <strong>Valor C (Média Mensal Prevista):</strong> Soma-se o Valor A com o Valor B e divide-se o total por 12.
              </p>
              <div className="p-2 bg-white border border-emerald-300 rounded font-mono text-xs font-bold text-center">
                Valor C = (Valor A + Valor B) ÷ 12
              </div>
              <p>
                <strong>Faixa do Saldo Limite (Decisão dos Anciãos):</strong> O corpo de anciãos deve escolher um valor entre <strong>duas e três vezes o Valor C</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1 font-semibold">
                <li>Limite Mínimo da Faixa: Valor C × 2</li>
                <li>Limite Máximo da Faixa: Valor C × 3</li>
              </ul>
              <p className="text-xs text-emerald-900 italic">
                * Importante: O aplicativo calcula e exibe a faixa exata, mas a escolha do valor final cabe exclusivamente ao corpo de anciãos conforme a realidade da congregação.
              </p>
            </div>
          </div>

          {/* Regras e Alertas do S-27b */}
          <div className="p-4 bg-slate-100 border border-slate-200 rounded-lg space-y-2 text-xs">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wide">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Princípios Importantes do S-27b (Parágrafos 9 e 10):
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-600">
              <li>
                <strong>Grandes despesas previstas não aumentam o saldo limite:</strong> Se a congregação estiver juntando dinheiro durante vários meses para uma compra futura (ex: equipamento), não se deve aumentar o saldo limite por essa razão. Essa quantia deve ser registrada na seção "Grandes despesas previstas" do S-30.
              </li>
              <li>
                <strong>Acompanhamento mês a mês:</strong> Após a aprovação, o secretário acompanha o campo [k] do S-30 ("Fundos disponíveis no final do mês"). Se o saldo ficar muito acima do saldo limite, o excedente pode ser enviado como donativo para a obra mundial; se ficar muito abaixo, os anciãos podem ajustar ou suspender temporariamente a resolução de donativo.
              </li>
              <li>
                <strong>Assinatura Obrigatória:</strong> A folha de cálculo e aprovação deve ser assinada pelos três irmãos da Comissão de Serviço da congregação e arquivada na pasta de aprovações permanentes.
              </li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
