import Image from "next/image";
import {safeWorkshopImage,safeWorkshopLink} from "@/lib/workshop-rich-text";
import {renderRichNode,type RichNode,type RichTextRules} from "@/ui/shared/RichText";

// Workshops also show quotes and images, link to any safe address and keep unknown nodes' text.
const WORKSHOP_RULES:RichTextRules={
  link:safeWorkshopLink,
  other(node,key,children){
    if(node.type==="blockquote")return <blockquote key={key}>{children}</blockquote>;
    if(node.type==="image"){
      const src=safeWorkshopImage(node.attrs?.src);if(!src)return null;
      return <Image unoptimized className="wk-inline-image" key={key} src={src} alt={typeof node.attrs?.alt==="string"?node.attrs.alt:""} width={1200} height={675}/>;
    }
    return <>{children}</>;
  },
};

export function WorkshopRichText({document}:{document?:Record<string,unknown>}){
  return <div className="wk-prose">{renderRichNode((document||{}) as RichNode,"root",WORKSHOP_RULES)}</div>;
}
