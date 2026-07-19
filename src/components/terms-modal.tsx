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
    if (!loading && settings) {
      const hasAccepted = !!settings.acceptedTermsAt && settings.acceptedTermsVersion === "v1_2026-07";
      setIsOpen(!hasAccepted);
    }
  }, [loading, settings]);

  const handleAccept = async () => {
    if (!accepted) return;
    setIsSaving(true);
    try {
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
              <p className="text-slate-500 font-semibold mb-2">Última atualização: Julho de 2026</p>
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">1. Aceitação</h4>
                <p>Ao utilizar o aplicativo Controle de Donativos, o usuário concorda integralmente com estes Termos de Uso.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">2. Objetivo</h4>
                <p>O aplicativo Controle de Donativos foi desenvolvido para fornecer ferramentas práticas de gestão financeira consolidada para congregações locais, facilitando o registro do livro-caixa, entradas de donativos, despesas e emissão de relatórios de auditoria financeira mensal e anual de forma segura.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">3. Cadastro</h4>
                <p>Quando necessário: as informações deverão ser verdadeiras; o usuário é responsável pela segurança da conta; o compartilhamento de senhas é de responsabilidade do usuário.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">4. Uso permitido</h4>
                <p>É permitido utilizar o aplicativo exclusivamente para as finalidades previstas.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">5. É proibido</h4>
                <p>O usuário não poderá: tentar invadir servidores; explorar falhas; distribuir vírus; modificar o aplicativo; copiar partes protegidas; utilizar robôs para acesso automatizado sem autorização; utilizar informações falsas; praticar atividades ilegais; violar direitos autorais; prejudicar outros usuários.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">6. Suspensão</h4>
                <p>Poderemos suspender ou encerrar contas que violem estes Termos.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">7. Atualizações</h4>
                <p>O aplicativo poderá receber atualizações sem aviso prévio.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">8. Disponibilidade</h4>
                <p>Não garantimos disponibilidade ininterrupta dos serviços. Poderão ocorrer manutenções programadas ou emergenciais.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">9. Propriedade intelectual</h4>
                <p>Todo o conteúdo do aplicativo pertence ao desenvolvedor ou aos respectivos titulares. É proibida a reprodução sem autorização.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">10. Limitação de responsabilidade</h4>
                <p>Não nos responsabilizamos por: falhas da internet; problemas do dispositivo; indisponibilidade de serviços de terceiros; uso inadequado do aplicativo; perdas decorrentes do descumprimento destes Termos.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">11. Cancelamento</h4>
                <p>O usuário poderá deixar de utilizar o aplicativo a qualquer momento. Também poderá solicitar a exclusão da conta.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">12. Alterações</h4>
                <p>Os Termos poderão ser modificados sempre que necessário.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">13. Legislação</h4>
                <p>Estes Termos são regidos pelas leis da República Federativa do Brasil, especialmente pela Lei Geral de Proteção de Dados (LGPD), pelo Marco Civil da Internet e demais normas aplicáveis.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-slate-500 font-semibold mb-2">Última atualização: Julho de 2026</p>
              <p>
                Bem-vindo(a) ao <strong>Controle de Donativos</strong>. Nós valorizamos sua privacidade e estamos comprometidos em proteger suas informações pessoais. Esta Política de Privacidade explica como coletamos, utilizamos, armazenamos, protegemos e, quando necessário, compartilhamos seus dados ao utilizar nosso aplicativo de controle contábil. Ao utilizar o aplicativo, você declara que leu e concorda com esta Política de Privacidade.
              </p>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">1. Quem somos</h4>
                <p>Este aplicativo é desenvolvido e mantido por:</p>
                <ul className="list-disc pl-4 mt-1 space-y-1">
                  <li><strong>Desenvolvedor:</strong> Averton Silva Dias</li>
                  <li><strong>E-mail para contato:</strong> tonaplicativos@gmail.com</li>
                  <li><strong>Site:</strong> <a href="https://aplicativos-ton.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">https://aplicativos-ton.vercel.app/</a></li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">2. Quais dados coletamos</h4>
                <p>Dependendo das funcionalidades utilizadas, o aplicativo poderá coletar:</p>
                <ul className="list-disc pl-4 mt-1 space-y-1">
                  <li><strong>Dados informados pelo usuário:</strong> Nome, E-mail, Foto de perfil, Telefone (quando necessário), e dados cadastrados voluntariamente.</li>
                  <li><strong>Dados da conta:</strong> Identificador do usuário (UID) e informações de autenticação.</li>
                  <li><strong>Dados do dispositivo:</strong> Modelo do aparelho, sistema operacional, idioma, fuso horário, endereço IP, identificadores técnicos.</li>
                  <li><strong>Dados de uso:</strong> Horário de acesso, recursos utilizados, informações para diagnóstico de erros e estatísticas de utilização.</li>
                  <li><strong>Notificações:</strong> Caso autorizado, token de notificações (Firebase Cloud Messaging).</li>
                  <li><strong>Localização:</strong> Somente quando necessária para determinada funcionalidade e mediante autorização.</li>
                  <li><strong>Câmera, Microfone e Arquivos:</strong> Somente quando necessário/autorizado ou quando você decidir selecionar e enviar arquivos.</li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">3. Dados que NÃO coletamos</h4>
                <p>Não coletamos informações além das necessárias para o funcionamento do aplicativo. Jamais coletamos dados ocultos ou realizamos monitoramento sem conhecimento do usuário.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">4. Como utilizamos seus dados</h4>
                <p>Os dados poderão ser utilizados para: criar e manter sua conta; sincronizar informações; armazenar dados na nuvem; autenticar usuários; melhorar o desempenho; corrigir erros; oferecer suporte; enviar notificações autorizadas; proteger contra fraudes; e cumprir obrigações legais.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">5. Compartilhamento de informações</h4>
                <p>Não vendemos, alugamos ou comercializamos informações pessoais. Os dados poderão ser compartilhados apenas quando necessário para: funcionamento dos serviços utilizados; processamento de autenticação; armazenamento em nuvem; envio de notificações; cumprimento de obrigação legal ou determinação judicial.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">6. Serviços de terceiros</h4>
                <p>Este aplicativo poderá utilizar serviços como: Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase Cloud Messaging (FCM), Firebase Crashlytics, Firebase Analytics, Google Sign-In, Apple Sign-In, Google Play Services e Apple Services. Cada serviço possui sua própria Política de Privacidade.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">7. Segurança das informações</h4>
                <p>Empregamos medidas técnicas e administrativas para proteger os dados contra acesso não autorizado, alteração, destruição, divulgação indevida ou perda. Embora adotemos boas práticas de segurança, nenhum sistema é completamente imune a riscos.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">8. Retenção dos dados</h4>
                <p>Os dados permanecerão armazenados apenas pelo tempo necessário para fornecer os serviços, cumprir obrigações legais ou atender solicitações do usuário. Após esse período, poderão ser excluídos ou anodizados.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">9. Direitos do usuário</h4>
                <p>Nos termos da legislação aplicável, o usuário poderá solicitar: confirmação do tratamento; acesso aos dados; correção de informações; atualização cadastral; exclusão da conta; exclusão dos dados pessoais; portabilidade dos dados; e revogação do consentimento.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">10. Exclusão da conta</h4>
                <p>O usuário poderá solicitar a exclusão da conta. Após a confirmação, a conta será removida e os dados poderão ser excluídos, salvo quando a legislação exigir sua manutenção.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">11. Cookies e tecnologias semelhantes</h4>
                <p>Quando aplicável, poderão ser utilizados cookies ou identificadores para autenticação, segurança, funcionamento do aplicativo e melhoria da experiência.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">12. Menores de idade</h4>
                <p>Caso o aplicativo seja destinado a menores, a utilização deverá ocorrer conforme a legislação aplicável e, quando necessário, mediante autorização dos responsáveis.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">13. Alterações desta Política</h4>
                <p>Esta Política poderá ser atualizada periodicamente. A versão mais recente estará sempre disponível.</p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-1">14. Contato</h4>
                <p>Caso tenha dúvidas sobre esta Política, entre em contato através do e-mail: <strong className="text-primary">tonaplicativos@gmail.com</strong></p>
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
