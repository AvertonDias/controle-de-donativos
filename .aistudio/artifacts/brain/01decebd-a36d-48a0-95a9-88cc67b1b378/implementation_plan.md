# Plano de Implementação: Adicionar opção de registro (Valores ou Apenas Observações)

## Objetivo
Adicionar a flexibilidade de registrar apenas uma observação (sem valores monetários) ou registrar valores + observações no modal de novo recibo.

## Mudanças Necessárias

### `src/components/ledger/add-entry-modal.tsx`
1. **Estado**: Adicionar `entryType` (`'values' | 'observation'`) como estado.
2. **Interface**: Adicionar uma escolha (ex: `RadioGroup` ou botões de seleção) no topo do formulário do modal para alternar entre "Registrar valores" e "Apenas observação".
3. **Renderização Condicional**:
    - Envolver os campos de "Obra Mundial", "Congregação" e a seção de "Total" em uma condição: `entryType === 'values'`.
4. **Lógica de Submissão (`handleSubmit`)**:
    - Se `entryType === 'observation'`, garantir que `worldwideWork` e `congregation` sejam submetidos como `0`.

## Verificação
- Compilar o applet (`compile_applet`).
- Testar a alternância entre os modos e garantir que o formulário funciona corretamente em ambos os casos.
