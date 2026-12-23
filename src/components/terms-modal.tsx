"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FileText, ShieldCheck, Check } from "lucide-react";
import { useUserSettings } from "@/lib/settings-store";

interface TermsModalProps {
  userId: string;
}

export function TermsModal({ userId }: TermsModalProps) {
  const { settings, updateSettings, loading } = useUserSettings(userId);
  const [isOpen, setIsOpen] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<"terms" | "privacy">("terms");
  const [isSaving, setIsSaving] = React.useState(false);

  // Exibe o modal se o usuário estiver carregado, as configurações carregadas e o usuário NÃO aceitou a versão mais recente dos termos.
  React.useEffect(() => {
    if (typeof window !== 'undefined' && userId) {
      try {
        const localAccepted = localStorage.getItem(`donativos_terms_accepted_${userId}`);
        if (localAccepted === 'true') {
          setIsOpen(false);
          return;
        }
      } catch {
        // Segue verificação pelos dados carregados do Firestore
      }
    }

    if (!loading && settings) {
      const hasAccepted = !!settings.acceptedTermsAt && settings.acceptedTermsVersion === "v1_2026-07";
      setIsOpen(!hasAccepted);
    }
  }, [loading, settings, userId]);

  const handleAccept = async () => {
    if (!accepted) return;
    setIsSaving(true);
    try {
      if (typeof window !== 'undefined' && userId) {
        try {
          localStorage.setItem(`donativos_terms_accepted_${userId}`, 'true');
        } catch {
          // Ignora indisponibilidade de armazenamento local
        }
      }
      await updateSettings({
        acceptedTermsAt: new Date().toISOString(),
        acceptedTermsVersion: "v1_2026-07",
      });
      setIsOpen(false);
    } catch (error) {
      console.error("Erro ao aceitar os termos:", error);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col p-6 rounded-2xl [&>button]:hidden" onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-2.5 text-primary">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
            <DialogTitle className="text-xl font-headline font-bold">Termos & Privacidade Atualizados</DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500 leading-relaxed">
            Para continuar usando o aplicativo <strong>Controle de Donativos</strong>, revise e aceite os novos termos em total conformidade com a LGPD (Lei Geral de Proteção de Dados).
          </DialogDescription>
        </DialogHeader>

        {/* Abas para alternar */}
        <div className="flex border-b border-slate-100 gap-1 mt-1">
          <button
            type="button"
            onClick={() => setActiveTab("terms")}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition-all border-b-2 -mb-px ${
              activeTab === "terms"
                ? "border-primary text-primary"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <FileText className="h-4 w-4" />
            Termos de Uso
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("privacy")}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold transition-all border-b-2 -mb-px ${
              activeTab === "privacy"
                ? "border-emerald-600 text-emerald-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Política de Privacidade
          </button>
        </div>

        {/* Conteúdo dinâmico com base na aba ativa */}
        <div className="flex-1 overflow-y-auto pr-2 my-2 space-y-4 text-xs text-slate-600 leading-relaxed border-b py-4 min-h-[220px] max-h-[350px]">
          {activeTab === "terms" ? (
            <div className="space-y-4">
              <p className="text-slate-500 font-semibold mb-2">Última atualização: 19 de julho de 2026</p>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">1. Aceitação</h4>
                <p>Bem-vindo ao Controle de Donativos, um aplicativo desenvolvido pela Ton Aplicativos. Ao criar uma conta ou utilizar este aplicativo, o usuário declara que leu, compreendeu e concorda com estes Termos de Uso e com a Política de Privacidade. Caso não concorde com qualquer disposição destes Termos, o usuário não deverá utilizar o aplicativo.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">2. Finalidade</h4>
                <p>O Controle de Donativos foi desenvolvido para auxiliar na organização, registro e acompanhamento de informações relacionadas aos donativos de congregações. O aplicativo busca facilitar o controle dos registros, conferências, auditorias internas e emissão de relatórios, oferecendo uma ferramenta prática e segura para os usuários autorizados.</p>
                <p className="mt-2 text-slate-700 italic font-medium">"O irmão que verificou a contagem deve entregar o Recibo original ao secretário, que guardará todos os Recibos para a auditoria que é feita a cada três meses."</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">3. Público-alvo</h4>
                <p>Este aplicativo destina-se aos irmãos designados para exercer atividades relacionadas ao controle dos registros financeiros da congregação. O uso por outras pessoas é de inteira responsabilidade do usuário.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">4. Cadastro e acesso</h4>
                <p>O acesso ao aplicativo exige autenticação. O login poderá ser realizado por: Conta Google; E-mail e senha. Cada usuário é responsável por manter suas credenciais em segurança. O usuário responde por toda atividade realizada em sua conta.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">5. Responsabilidade pelas informações</h4>
                <p>Todas as informações registradas no aplicativo são inseridas pelo próprio usuário. O usuário declara que possui autorização para registrar os dados necessários ao desempenho de suas atividades e compromete-se a manter tais informações corretas e atualizadas.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">6. Uso permitido</h4>
                <p>É permitido utilizar o aplicativo para: registrar entradas e saídas; organizar categorias; controlar registros contábeis; emitir relatórios em PDF; compartilhar relatórios quando necessário; consultar históricos; excluir ou atualizar registros.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">7. É proibido</h4>
                <p>É proibido: utilizar o aplicativo para fins ilícitos; fornecer informações falsas; compartilhar contas de acesso; tentar acessar dados de outros usuários; explorar vulnerabilidades do sistema; copiar, modificar ou distribuir o aplicativo sem autorização; utilizar os registros para finalidade diferente daquela para a qual foram cadastrados; divulgar informações confidenciais sem autorização.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">8. Confidencialidade</h4>
                <p>Os registros armazenados no aplicativo podem conter informações financeiras e dados pessoais. O usuário compromete-se a manter absoluto sigilo sobre essas informações, utilizando-as exclusivamente para as atividades às quais se destinam. A Ton Aplicativos recomenda que o dispositivo utilizado possua senha, biometria ou outro mecanismo de proteção contra acesso não autorizado.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">9. Dados armazenados</h4>
                <p>Cada usuário possui uma base de dados individual. As informações cadastradas não são compartilhadas automaticamente com outros usuários. O acesso aos registros é restrito ao titular da conta autenticada.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">10. Relatórios</h4>
                <p>O aplicativo permite gerar relatórios em formato PDF. Após sua geração, o usuário é responsável pelo armazenamento, impressão ou compartilhamento desses documentos. A Ton Aplicativos não controla a utilização dos arquivos exportados após seu compartilhamento.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">11. Funcionamento Offline</h4>
                <p>O aplicativo pode funcionar parcialmente sem conexão com a internet. Quando houver conexão disponível, as informações poderão ser sincronizadas automaticamente com o banco de dados.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">12. Serviços utilizados</h4>
                <p>Para funcionamento do aplicativo poderão ser utilizados serviços como: Firebase Authentication; Cloud Firestore; Firebase Storage (quando aplicável); Recursos nativos de compartilhamento do dispositivo. Cada serviço possui suas próprias políticas de funcionamento.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">13. Disponibilidade</h4>
                <p>Embora a Ton Aplicativos busque manter o aplicativo disponível continuamente, poderão ocorrer interrupções temporárias para: manutenção; atualização; melhorias; falhas na internet; indisponibilidade de serviços de terceiros. Não é garantido funcionamento ininterrupto.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">14. Propriedade intelectual</h4>
                <p>Todos os direitos sobre o aplicativo pertencem à Ton Aplicativos. É proibida a reprodução, engenharia reversa, modificação ou distribuição do aplicativo sem autorização prévia e por escrito.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">15. Limitação de responsabilidade</h4>
                <p>A Ton Aplicativos não se responsabiliza por: informações cadastradas pelos usuários; utilização incorreta do aplicativo; perda de dados causada por exclusão realizada pelo próprio usuário; indisponibilidade dos serviços do Google ou de outros fornecedores; danos decorrentes do compartilhamento indevido de relatórios ou documentos exportados.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">16. Exclusão de conta e registros</h4>
                <p>O usuário poderá excluir sua conta e seus registros utilizando as funcionalidades disponibilizadas pelo aplicativo. Após a exclusão, os dados serão removidos permanentemente, ressalvadas as hipóteses de retenção obrigatória previstas em lei.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">17. Atualizações</h4>
                <p>O aplicativo poderá receber atualizações para: melhorar o desempenho; corrigir falhas; aumentar a segurança; adicionar novas funcionalidades. O uso contínuo do aplicativo após uma atualização representa a aceitação da versão mais recente destes Termos.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">18. Alterações destes Termos</h4>
                <p>A Ton Aplicativos poderá alterar estes Termos sempre que necessário para atender alterações legais, técnicas ou operacionais. A versão atualizada substituirá automaticamente as versões anteriores.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">19. Aviso Legal</h4>
                <p>O Controle de Donativos é uma ferramenta independente desenvolvida pela Ton Aplicativos. O aplicativo foi criado para auxiliar na organização de registros internos. Salvo indicação expressa, este aplicativo não possui vínculo, não é afiliado e não é endossado por qualquer organização, entidade religiosa ou instituição.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">20. Legislação aplicável</h4>
                <p>Estes Termos são regidos pelas leis da República Federativa do Brasil, especialmente: Lei Geral de Proteção de Dados (Lei nº 13.709/2018 – LGPD); Marco Civil da Internet (Lei nº 12.965/2014); Código Civil Brasileiro; Demais normas aplicáveis.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">21. Contato</h4>
                <p>Ton Aplicativos. E-mail: tonaplicativos@gmail.com. Site: <a href="https://aplicativos-ton.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">https://aplicativos-ton.vercel.app/</a></p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-slate-500 font-semibold mb-2">Última atualização: 19 de julho de 2026</p>
              <p>
                A Ton Aplicativos respeita a privacidade de seus usuários e está comprometida com a proteção dos dados pessoais tratados pelo aplicativo Controle de Donativos. Esta Política explica como as informações são coletadas, utilizadas, armazenadas e protegidas, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 – LGPD) e com as diretrizes aplicáveis da Google Play e da Apple App Store. Ao utilizar este aplicativo, o usuário declara que leu e concorda com esta Política.
              </p>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">1. Quem somos</h4>
                <p>Este aplicativo é desenvolvido e mantido por: Ton Aplicativos. E-mail: tonaplicativos@gmail.com. Site: <a href="https://aplicativos-ton.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">https://aplicativos-ton.vercel.app/</a></p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">2. Finalidade do aplicativo</h4>
                <p>O Controle de Donativos foi desenvolvido para auxiliar no registro, organização e acompanhamento de informações relacionadas aos donativos da congregação, facilitando controles internos, conferências, auditorias e emissão de relatórios. O aplicativo foi projetado para utilização por irmãos designados responsáveis pelo controle contábil da congregação.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">3. Dados coletados</h4>
                <p><strong>Dados da conta:</strong> Nome do usuário, endereço de e-mail e identificador exclusivo (UID) do Firebase Authentication. <br />
                <strong>Dados cadastrados pelo usuário:</strong> Nome da congregação, número da congregação, nome de irmãos, valores de entradas e saídas, datas dos lançamentos, categorias financeiras, observações e informações utilizadas na elaboração de relatórios.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">4. Dados que NÃO coletamos</h4>
                <p>O aplicativo não coleta: senhas bancárias, números de cartão, chaves Pix, contas bancárias, dados biométricos, localização GPS, contatos do aparelho, fotografias, gravações de áudio, vídeos, nem realiza monitoramento do dispositivo.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">5. Finalidade do tratamento</h4>
                <p>As informações são utilizadas para: registro de donativos, organização de lançamentos, geração de relatórios (PDF), conferência de movimentações, apoio às auditorias internas e sincronização segura entre dispositivos do próprio usuário.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">6. Compartilhamento</h4>
                <p>A Ton Aplicativos não vende, comercializa ou compartilha dados pessoais. As informações permanecem privadas na conta do usuário, sendo compartilhadas apenas com os serviços necessários (Firebase) ou por determinação legal.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">7. Armazenamento e Relatórios</h4>
                <p>Dados são armazenados no Google Cloud Firestore com recursos locais para uso offline. Relatórios em PDF são gerados exclusivamente por solicitação do usuário.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">8. Segurança e Confidencialidade</h4>
                <p>Empregamos medidas técnicas e administrativas para proteger as informações. As informações possuem natureza confidencial e o usuário compromete-se a utilizá-lo com responsabilidade, preservando o sigilo dos registros.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">9. Direitos e Exclusão</h4>
                <p>Nos termos da LGPD, o usuário pode solicitar acesso, correção, atualização ou exclusão de dados e da conta. As solicitações podem ser encaminhadas para: tonaplicativos@gmail.com.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">10. Aviso Legal</h4>
                <p>O Controle de Donativos é uma ferramenta independente. Este aplicativo não possui vínculo, não é afiliado e não é endossado por qualquer organização, entidade religiosa ou instituição.</p>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé com checkbox e botão */}
        <div className="space-y-4 pt-2">
          <div className="flex items-start gap-2.5 bg-slate-50 border border-slate-100 p-3 rounded-xl">
            <Checkbox
              id="terms-acceptance-check"
              checked={accepted}
              onCheckedChange={(checked) => setAccepted(!!checked)}
              className="mt-0.5 border-slate-300 data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
            />
            <Label htmlFor="terms-acceptance-check" className="text-[11px] font-medium text-slate-600 leading-normal cursor-pointer select-none">
              Li, compreendi e concordo integralmente com os <strong>Termos de Uso</strong> e com a <strong>Política de Privacidade</strong> de acordo com as normas da LGPD.
            </Label>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!accepted || isSaving}
              onClick={handleAccept}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-10 px-6 rounded-xl transition-all shadow-md shadow-emerald-600/10 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isSaving ? (
                <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Confirmar e Continuar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
