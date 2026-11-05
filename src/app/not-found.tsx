import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
      <div className="text-center space-y-4 max-w-md">
        <h1 className="text-4xl font-bold text-slate-900">404</h1>
        <h2 className="text-xl font-semibold text-slate-700">Página Não Encontrada</h2>
        <p className="text-sm text-slate-500">
          A página que você está procurando não existe ou foi movida.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary/90 rounded-md shadow-sm transition-colors"
        >
          Voltar para o Início
        </Link>
      </div>
    </div>
  );
}
