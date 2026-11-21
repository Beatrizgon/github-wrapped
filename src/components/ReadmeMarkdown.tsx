// src/components/ReadmeMarkdown.tsx
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

interface ReadmeMarkdownProps {
  /** owner/repo, usado para resolver links e imagens relativos */
  fullName: string;
  markdown: string;
}

// Permite o atributo `align` (muito usado em READMEs para centralizar logo/badges);
// o resto segue o schema padrão, que é baseado no sanitizador do próprio GitHub.
const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    p: [...(defaultSchema.attributes?.p ?? []), 'align'],
    div: [...(defaultSchema.attributes?.div ?? []), 'align'],
    h1: [...(defaultSchema.attributes?.h1 ?? []), 'align'],
    img: [...(defaultSchema.attributes?.img ?? []), 'align', 'width', 'height'],
  },
};

const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * READMEs usam caminhos relativos ao repo (`./docs/logo.png`).
 * Fora do GitHub eles quebrariam, então apontamos para o repo original:
 * imagens vão para o arquivo "raw" e links para a página do arquivo.
 */
function resolveRepoUrl(url: string, fullName: string, isImage: boolean): string {
  if (!url || url.startsWith('#') || ABSOLUTE_URL.test(url)) return url;
  const path = url.replace(/^\.?\//, '');
  return isImage
    ? `https://raw.githubusercontent.com/${fullName}/HEAD/${path}`
    : `https://github.com/${fullName}/blob/HEAD/${path}`;
}

// export default para funcionar com React.lazy (carregado só quando um README é aberto)
export default function ReadmeMarkdown({ fullName, markdown }: ReadmeMarkdownProps) {
  return (
    <div className="readme-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // rehype-raw interpreta o HTML que vem no README e o sanitize logo depois
        // remove o que for perigoso (script, onclick, iframe...). A ordem importa.
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        urlTransform={(url, key, node) =>
          defaultUrlTransform(resolveRepoUrl(url, fullName, node.tagName === 'img' && key === 'src'))
        }
        components={{
          // Links externos abrem em nova aba; âncoras (#secao) continuam na mesma página.
          a: ({ href, title, children }) => (
            <a href={href} title={title} {...(href?.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
              {children}
            </a>
          ),
          img: ({ src, alt, title, width, height }) => (
            <img src={src} alt={alt ?? ''} title={title} width={width} height={height} loading="lazy" />
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
