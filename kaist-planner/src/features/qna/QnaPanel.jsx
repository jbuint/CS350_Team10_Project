import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BookMarked, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import qnaItems from './qnaData.json'
import { findQnaItem } from './qnaMatch.js'

const NOT_FOUND_ANSWER = '비슷한 질문을 찾지 못했어요. 아래 자주 묻는 질문에서 골라 주세요.'

export default function QnaPanel({ planName, term, progress, gpa, open = true, onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const inputRef = useRef(null)
  const endRef = useRef(null)
  const nextId = useRef(0)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages])

  function answerFor(item) {
    if (item?.id === 'remaining' && progress) {
      return progress.unearned === null ? '입학년도와 주전공의 총학점 기준을 학사요람에서 확인해 주세요.'
        : `총 이수 학점 기준으로 ${progress.unearned}학점이 남았습니다. 세부 항목은 졸업요건에서 확인할 수 있습니다.`
    }
    if (item?.id === 'gpa-expected' && gpa) {
      const current = gpa.current == null ? '이수 성적 없음' : gpa.current.toFixed(2)
      const projected = gpa.projected == null ? '계산할 성적 없음' : gpa.projected.toFixed(2)
      return `현재 평점 ${current} · 예상 평점 ${projected}. ${item.answer}`
    }
    return item?.answer ?? NOT_FOUND_ANSWER
  }

  function ask(question, picked) {
    const item = picked ?? findQnaItem(question, qnaItems)
    nextId.current += 1
    setMessages((previous) => [...previous, {
      id: nextId.current,
      question,
      answer: answerFor(item),
      source: item ? item.source : null,
    }])
  }

  function submit(event) {
    event.preventDefault()
    const question = text.trim()
    if (!question) return
    ask(question)
    setText('')
  }

  if (!open) return null

  return (
    <section
      aria-label="학사 Q&A"
      onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}
      className="fixed right-6 bottom-[120px] z-40 flex h-[600px] max-h-[calc(100dvh-144px)] w-[400px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-[0_8px_24px_rgba(13,26,51,0.12)] [word-break:keep-all]"
    >
      <header className="flex shrink-0 items-center justify-between bg-primary px-[18px] py-[14px] text-primary-foreground">
        <div className="flex flex-col">
          <h2 className="text-[16px] leading-[1.5] font-bold">학사 Q&amp;A</h2>
          <p className="text-[12px] leading-[1.45] opacity-80">{[planName || '현재 플랜', term].filter(Boolean).join(' · ')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="학사 Q&A 닫기"
          className="flex size-[18px] items-center justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </button>
      </header>

      <div
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#f5f7fa] px-4 pt-4 pb-4"
      >
        {messages.map((message) => (
          <div key={message.id} className="flex flex-col gap-3">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-lg bg-primary px-3 py-2 text-[14px] leading-[1.45] font-medium text-primary-foreground">
                {message.question}
              </p>
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-card px-[14px] py-3">
              <p className="text-[14px] leading-[1.45] font-medium">{message.answer}</p>
              {message.source && (
                <p className="flex items-center gap-1.5 text-[12px] leading-[1.45] text-muted-foreground">
                  <BookMarked className="size-3 shrink-0" aria-hidden="true" />
                  {message.source}
                </p>
              )}
            </div>
          </div>
        ))}

        <div className="flex flex-col gap-2">
          <p className="text-[12px] leading-[1.45] font-semibold text-muted-foreground">자주 묻는 질문</p>
          <div className="flex flex-col items-start gap-2">
            {qnaItems.map((item) => (
              <Button
                key={item.id}
                type="button"
                variant="outline"
                onClick={() => ask(item.question, item)}
                className="h-auto rounded-md bg-card px-3 py-2 text-left text-[14px] leading-[1.45] font-medium whitespace-normal text-primary"
              >
                {item.question}
              </Button>
            ))}
          </div>
        </div>
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex shrink-0 items-center gap-2 border-t border-border bg-card p-3">
        <Input
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="질문 입력"
          aria-label="질문 입력"
          className="min-h-8 flex-1 rounded-lg text-[14px]"
        />
        <Button type="submit" size="icon" aria-label="질문 보내기" className="size-10 rounded-md">
          <ArrowUpRight className="size-[18px]" aria-hidden="true" />
        </Button>
      </form>
    </section>
  )
}