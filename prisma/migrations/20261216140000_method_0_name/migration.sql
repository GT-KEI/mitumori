-- METHOD_0（見積の形式の判定）の選択肢名を「GT⇔ES見積形式」にする
UPDATE "m_company" SET "name" = 'GT⇔ES見積形式'
WHERE "code" = 'METHOD_0' AND "name" = 'スラリー系機械撹拌式深層混合処理工法';
