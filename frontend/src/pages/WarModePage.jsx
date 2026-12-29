import { useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import StatePanel from "../components/ui/StatePanel";

/** Not in the menu until it exists; the address stays for old links. */
export default function WarModePage() {
  const navigate = useNavigate();
  return <StatePanel title="Chế độ Chiến chưa mở" action={<Button type="button" onClick={() => navigate("/tenses")}>Vào học tập</Button>}>Em tiếp tục luyện các bài học trước nhé.</StatePanel>;
}
