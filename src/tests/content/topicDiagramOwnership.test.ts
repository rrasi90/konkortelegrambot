import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TopicDiagramVisualizer } from '../../components/TopicDiagramVisualizer';
import { BOOK_CHAPTERS } from '../../data/bookChaptersRepo';
import { resolveTagDiagrams, resolveTopicDiagram } from '../../lib/topicDiagrams';
import { MASTER_YEARLY_KONKOR_QUESTIONS, type KonkorCourseSectionId } from '../../data/yearlyKonkorExams';

const renderDiagram = (props: {
  courseId?: KonkorCourseSectionId;
  nodeId?: string;
  topic?: string;
}) => renderToStaticMarkup(React.createElement(TopicDiagramVisualizer, props));

const islamChapters = Object.values(BOOK_CHAPTERS)
  .flat()
  .filter((chapter) => chapter.id.startsWith('ch.isl.'));

const theoriesTitles = ['Porter', 'Mintzberg', 'Managerial Grid', 'Maslow', 'Five Forces'];

describe('مالکیت نمودار بر درس', () => {
  it('ده فصل درس اسلام هیچ نمودار درس تئوری‌های مدیریت نمی‌گیرد', () => {
    expect(islamChapters).toHaveLength(10);
    for (const chapter of islamChapters) {
      const html = renderDiagram({
        nodeId: chapter.nodes[0] || '',
        topic: `${chapter.title} ${chapter.points.join(' ')}`,
      });
      for (const title of theoriesTitles) {
        expect(html, `${chapter.id} نباید نمودار ${title} بگیرد`).not.toContain(title);
      }
    }
  });

  it('فصل «نظام ارزش‌ها» اسلام به‌جای زنجیرهٔ ارزش پورتر، نمودار اسلامی می‌گیرد', () => {
    const chapter = islamChapters.find((item) => item.id === 'ch.isl.2');
    expect(chapter).toBeTruthy();
    const html = renderDiagram({
      nodeId: chapter!.nodes[0],
      topic: `${chapter!.title} ${chapter!.points.join(' ')}`,
    });
    expect(html).toContain('وظایف مدیریت اسلامی');
    expect(html).not.toContain('Porter');
  });

  it('فصل «رهبری علوی» اسلام شبکهٔ رهبری بلیک و موتون نمی‌گیرد', () => {
    const chapter = islamChapters.find((item) => item.id === 'ch.isl.7');
    expect(chapter).toBeTruthy();
    const html = renderDiagram({ courseId: 'islamic', topic: `${chapter!.title} ${chapter!.points.join(' ')}` });
    expect(html).toContain('وظایف مدیریت اسلامی');
    expect(html).not.toContain('بلیک');
  });

  it('درس تئوری‌های مدیریت همان نمودارهای خودش را نگه می‌دارد', () => {
    expect(resolveTopicDiagram({ courseId: 'management_theories', topic: 'ارکان پنج‌گانه مینتزبرگ' })).toBe(
      'mintzberg'
    );
    expect(resolveTopicDiagram({ courseId: 'management_theories', topic: 'شبکهٔ رهبری بلیک و موتون' })).toBe(
      'managerial_grid'
    );
    expect(resolveTopicDiagram({ courseId: 'management_theories', topic: 'زنجیره ارزش پورتر' })).toBe('value_chain');
  });

  it('نمودار هر درس فقط در همان درس فعال می‌شود', () => {
    expect(resolveTopicDiagram({ courseId: 'islamic', topic: 'زنجیره ارزش پورتر' })).toBeNull();
    expect(resolveTopicDiagram({ courseId: 'marketing', topic: 'ارزش ویژهٔ برند' })).toBeNull();
    expect(resolveTopicDiagram({ courseId: 'math_stats', topic: 'کانال توزیع' })).toBeNull();
  });

  it('برچسب‌های هاب اسلام فقط نمودارهای اسلامی را برمی‌گرداند', () => {
    expect(resolveTagDiagrams('islamic', ['maslow', 'رهبری', 'سازمان'])).toEqual([]);
    expect(resolveTagDiagrams('islamic', ['islamic_functions', 'islamic_control', 'islamic_functions'])).toEqual([
      'islamic_functions',
      'islamic_control',
    ]);
    expect(resolveTagDiagrams('management_theories', ['mintzberg', 'grid'])).toEqual([
      'mintzberg',
      'managerial_grid',
    ]);
  });
});

describe('نمودار سؤال‌های آزمون سالانه', () => {
  const islamQuestions = MASTER_YEARLY_KONKOR_QUESTIONS.filter(
    (question) => question.courseSectionId === 'islamic'
  );

  it('سؤال اسلامی با واژهٔ رهبری، نمودار غربی رهبری نمی‌گیرد', () => {
    expect(islamQuestions.length).toBeGreaterThan(0);
    for (const question of islamQuestions) {
      const html = renderDiagram({
        courseId: question.courseSectionId,
        nodeId: question.nodeId,
        topic: `${question.courseSectionTitle} ${question.text} ${question.designedFromTextbook}`,
      });
      expect(html).not.toContain('Managerial Grid');
      expect(html).not.toContain('Porter');
      expect(html).not.toContain('Mintzberg');
    }
  });
});
